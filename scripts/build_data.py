"""Rebuilds data/ from two public sources, with no key and nothing to install.

  python scripts/build_data.py [cache folder]

1. iShares Core S&P 500 ETF (IVV): what the index held at every close. This gives the weights.
2. Yahoo Finance: daily closes, adjusted for splits and spin-offs. This gives the returns.

Files are kept in the cache folder, so a second run only fetches the days it is missing. Only derived
figures are written to data/: percentage changes and weights, never prices. The build stops if the
companies do not add up to the funds.
"""
import csv, io, json, os, re, struct, sys, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from zoneinfo import ZoneInfo

YEAR = 2026
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'data')
CACHE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', '.cache')
NY = ZoneInfo('America/New_York')
AGENT = {'User-Agent': 'Mozilla/5.0'}
IVV = ('https://www.blackrock.com/varnish-api/blk-one01-product-data/product-data/api/v1/get-fund-document'
       '?appType=PRODUCT_PAGE&appSubType=ISHARES&targetSite=us-ishares&locale=en_US&portfolioId=239726'
       '&component=holdings&userType=individual&asOfDate=')

# A company keeps one row for the year, under the ticker it ends with.
RENAMED = {'MMC': 'MRSH', 'SATS': 'ECHO', 'BK': 'BNY', 'EQR': 'VMRK', 'PSKY': 'SKYD', 'VYLR WI': 'VYLR',
           'BRKB': 'BRK.B', 'BRK B': 'BRK.B', 'BFB': 'BF.B', 'BF B': 'BF.B'}
# Leftovers of takeovers and shares of spin-offs the index only held for a few days.
IGNORED = {'VSNTV UW', 'VGNT', '-', 'HOLX US', 'MBGL', 'SKYD WS', 'SKYD WS US', 'SKYD/WS US', 'SMDS'}
# Spin-offs that joined the index in their own right: day, parent, child, child shares for each parent
# share, parent shares after for each one before. The parent's move that day includes what it handed out.
SPUN = [('20260210', 'BDX', 'WAT', 0.1353, 1), ('20260601', 'FDX', 'FDXF', 0.5, 1),
        ('20260629', 'HON', 'HONA', 0.5, 0.5), ('20261001', 'CTVA', 'VYLR', 1, 1)]
# One company, two kinds of share. Equal weight counts the company once.
TWINS = {'GOOG': 'GOOGL', 'FOX': 'FOXA', 'NWS': 'NWSA'}
# The equal weight index resets every quarter. It takes effect after the first close here, and is worked
# out from prices at the second: the Wednesday before the second Friday of the month.
RESETS = {'20251219': '20251210', '20260320': '20260311', '20260618': '20260610',
          '20260918': '20260909', '20261218': '20261209'}


def fetch(url, path, good):
    if not (os.path.exists(path) and good(open(path, encoding='utf-8-sig').read())):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=40) as reply:
                text = reply.read().decode('utf-8-sig')
        except urllib.error.HTTPError as problem:
            if problem.code == 404: return None
            raise
        if not good(text):
            return None
        with open(path, 'w', encoding='utf-8', newline='') as file:
            file.write(text)
    return open(path, encoding='utf-8-sig').read()


def closes(ticker):
    """{day: close}, plus dividend-adjusted closes for the two funds."""
    name = ticker.replace('.', '-')
    start = int(datetime(YEAR - 1, 12, 8, tzinfo=NY).timestamp())
    stop = int(datetime(YEAR, 12, 31, 23, tzinfo=NY).timestamp())
    text = fetch(f'https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(name)}'
                 f'?period1={start}&period2={stop}&interval=1d&events=div%7Csplit',
                 os.path.join(CACHE, 'closes', f'{name}.json'), lambda t: '"timestamp"' in t)
    if text is None:
        return {}, {}
    reply = json.loads(text)['chart']['result'][0]
    days = [datetime.fromtimestamp(t, NY).strftime('%Y%m%d') for t in reply['timestamp']]
    price = reply['indicators']['quote'][0]['close']
    whole = reply['indicators']['adjclose'][0]['adjclose']
    return ({d: p for d, p in zip(days, price) if p}, {d: p for d, p in zip(days, whole) if p})


def holdings(day):
    """{ticker: (name, sector, value, price)} at that close."""
    said = lambda t: re.search(r'as of,"([^"]+)"', t[:300])
    good = lambda t: said(t) and datetime.strptime(said(t)[1], '%b %d, %Y').strftime('%Y%m%d') == day
    text = fetch(IVV + day, os.path.join(CACHE, 'holdings', f'{day}.csv'), good)
    if text is None:
        raise SystemExit(f'No holdings for {day}')
    number = lambda s: float(s.replace(',', '')) if s not in ('', '-') else 0.0
    held = {}
    for row in csv.DictReader(io.StringIO(text[text.index('Ticker,Name'):])):
        if row.get('Asset Class') != 'Equity' or row['Ticker'] in IGNORED:
            continue
        ticker = RENAMED.get(row['Ticker'], row['Ticker'])
        value = number(row['Quantity']) * number(row['Price'])
        if ticker == 'HOLX' and number(row['Price']) < 1:
            continue
        name, sector, sum_, price = held.get(ticker, (row['Name'], row['Sector'], 0, number(row['Price'])))
        held[ticker] = (name, sector, sum_ + value, price)
    return held


def main():
    for folder in ('closes', 'holdings'):
        os.makedirs(os.path.join(CACHE, folder), exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    spy, spy_whole = closes('SPY')
    rsp, rsp_whole = closes('RSP')
    line = {'size': closes('^GSPC')[0], 'equal': closes('^SPXEW')[0]}
    days = sorted(d for d in spy if d >= max(d for d in spy if d < f'{YEAR}0101'))
    with ThreadPoolExecutor(5) as pool:
        book = dict(zip(days, pool.map(holdings, days)))
    tickers = sorted({t for d in days for t in book[d]})
    with ThreadPoolExecutor(8) as pool:
        quotes = dict(zip(tickers, (c for c, _ in pool.map(closes, tickers))))
    unquoted = [t for t in tickers if len(quotes[t]) < 2]
    for t in unquoted:  # bought out, so no longer quoted: use the closes in the fund's own file
        quotes[t] = {d: book[d][t][3] for d in days if t in book[d]}
    print('closes from the fund file:', unquoted)

    warm = sorted(d for d in spy if min(RESETS.values()) <= d <= days[0])  # the days before the year starts
    run = warm + days[1:]
    move = {}
    for t in tickers:
        for a, b in zip(run, run[1:]):
            if a in quotes[t] and b in quotes[t]:
                move[t, b] = quotes[t][b] / quotes[t][a] - 1
    for day, parent, child, handed, kept in SPUN:
        before = days[days.index(day) - 1]
        now = book[day][parent][3] * kept + book[day][child][3] * handed
        move[parent, day] = now / book[before][parent][3] - 1

    # Weights at every close. By size: straight from the fund. Equal: reset each quarter, then left to drift.
    size, equal = [], []

    def level(day, priced, until):
        """One equal share for each company, then the drift since the prices it was worked out from."""
        held, firms = book[day], {}
        for t in held: firms.setdefault(TWINS.get(t, t), []).append(t)
        shares = {}
        for group in firms.values():
            whole = sum(held[t][2] for t in group)
            for t in group:
                shares[t] = held[t][2] / whole / len(firms)
                for d in run[run.index(priced) + 1:run.index(until) + 1]: shares[t] *= 1 + move.get((t, d), 0)
        return shares

    flat = level(days[0], min(RESETS.values()), days[0])
    for n, day in enumerate(days):
        held = book[day]
        total = sum(h[2] for h in held.values())
        size.append({t: h[2] / total for t, h in held.items()})
        if n:
            grown = {t: w * (1 + move.get((t, day), 0)) for t, w in flat.items()}
            for d, parent, child, handed, kept in SPUN:  # split the parent's value between the two
                if d == day and child not in grown:
                    part = held[child][3] * handed
                    part /= part + held[parent][3] * kept
                    grown[child] = grown[parent] * part
                    grown[parent] *= 1 - part
            left = sum(w for t, w in grown.items() if t not in held)
            joined = [t for t in held if t not in grown]
            flat = {t: w for t, w in grown.items() if t in held}
            for t in joined: flat[t] = left / len(joined)
            if day in RESETS: flat = level(day, RESETS[day], day)
        whole = sum(flat.values())
        flat = {t: w / whole for t, w in flat.items()}
        equal.append(dict(flat))

    # Do the companies add up to the funds?
    ours = {'size': [1.0], 'equal': [1.0]}
    for n in range(1, len(days)):
        for key, weights in (('size', size), ('equal', equal)):
            r = sum(w * move.get((t, days[n]), 0) for t, w in weights[n - 1].items())
            ours[key].append(ours[key][-1] * (1 + r))
    real = {key: [line[key][d] / line[key][days[0]] for d in days] for key in line}
    widest = {}
    for key in ours:
        widest[key] = max(abs(a - b) for a, b in zip(ours[key], real[key]))
        print(f'{key:6} companies {ours[key][-1]-1:+.4%}  index {real[key][-1]-1:+.4%}  widest gap {widest[key]:.4%}')
        if widest[key] > 0.004: raise SystemExit('The companies do not add up to the index')
    for a, b in zip(days, days[1:]):
        for t in size[days.index(a)]:
            if (t, b) not in move and t in size[days.index(b)]: raise SystemExit(f'No move for {t} on {b}')

    # Alphabet, Fox and News Corp each have two kinds of share. Join them, so a company is one row.
    def joined(day_weights): 
        out = {}
        for t, w in day_weights.items(): out[TWINS.get(t, t)] = out.get(TWINS.get(t, t), 0) + w
        return out
    firms = sorted({TWINS.get(t, t) for t in tickers})
    twin = {big: small for small, big in TWINS.items()}
    names = json.load(open(os.path.join(HERE, 'names.json'), encoding='utf-8'))
    sized, evened = [joined(w) for w in size], [joined(w) for w in equal]
    growth = {t: [] for t in firms}
    for t in firms:
        level_ = None
        for n, day in enumerate(days):
            if t not in sized[n]:
                level_ = None if n + 1 == len(days) or not any(t in w for w in sized[:n]) else level_
                growth[t].append(float('nan'))
                continue
            if level_ is None: level_ = 1.0
            elif t in twin:
                both = {x: size[n - 1][x] for x in (t, twin[t])}
                level_ *= 1 + sum(w * move[x, day] for x, w in both.items()) / sum(both.values())
            else: level_ *= 1 + move[t, day]
            growth[t].append(level_)

    count = [len(w) for w in sized]
    print('companies held each day:', min(count), 'to', max(count))
    sector = {t: next(book[d][t][1] for d in reversed(days) if t in book[d]) for t in firms}
    sector = {t: {'Communication': 'Communication Services'}.get(s, s) for t, s in sector.items()}
    lost = [t for t in firms if t not in names]
    if lost: raise SystemExit(f'Add to names.json: {lost}')
    market = {
        'days': [f'{d[:4]}-{d[4:6]}-{d[6:]}' for d in days],
        'size': [round((v - 1) * 100, 4) for v in real['size']],
        'equal': [round((v - 1) * 100, 4) for v in real['equal']],
        'withDividends': {'SPY': round((spy_whole[days[-1]] / spy_whole[days[0]] - 1) * 100, 2),
                          'RSP': round((rsp_whole[days[-1]] / rsp_whole[days[0]] - 1) * 100, 2)},
        'widestGap': {k: round(v * 100, 3) for k, v in widest.items()},
        'companies': [[t, names[t], sector[t]] for t in firms],
    }
    with open(os.path.join(OUT, 'market.json'), 'w', encoding='utf-8', newline='\n') as file:
        json.dump(market, file, ensure_ascii=False, separators=(',', ':'))
    # One row for each company, one column for each day: growth since it joined (32-bit float, NaN when it
    # was not in the index), then its weight by size and its equal weight (16-bit, 65535 = 10%).
    rows = len(firms) * len(days)
    short = lambda book_: [min(65535, round(book_[n].get(t, 0) * 655350)) for t in firms for n in range(len(days))]
    with open(os.path.join(OUT, 'companies.bin'), 'wb') as file:
        file.write(struct.pack(f'<{rows}f', *(v for t in firms for v in growth[t])))
        file.write(struct.pack(f'<{rows}H', *short(sized)))
        file.write(struct.pack(f'<{rows}H', *short(evened)))
    print(len(firms), 'companies,', len(days), 'days,', market['days'][-1], market['withDividends'])


if __name__ == '__main__':
    main()
