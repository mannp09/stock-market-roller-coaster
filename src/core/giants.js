/** The biggest companies, one seat each beside the train, for every day. */

/** Names as people say them, so they fit next to a ball. */
const SHORT = {
  'Advanced Micro Devices': 'AMD', 'Berkshire Hathaway': 'Berkshire', 'JPMorgan Chase': 'JPMorgan', 'Johnson & Johnson': 'J&J',
  'Lilly (Eli)': 'Eli Lilly', 'Meta Platforms': 'Meta', 'Meta (Facebook)': 'Meta', 'Micron Technology': 'Micron',
  'Procter & Gamble': 'P&G', 'UnitedHealth Group': 'UnitedHealth',
};
export const shortName = (name) => SHORT[name] ?? name;

/** A newcomer takes a seat when it is this much bigger than the smallest one sitting, so nobody swaps back and forth. */
const EDGE = 1.06;

/**
 * Who sits where on each day. A company keeps its seat for as long as it stays among the biggest.
 * @param {{count: number, rows: number[], heft: (row: number, day: number) => number}} market `heft` is the
 *   share of the index, 0 to 1, and 0 when a company is not in it
 * @param {number} seats
 * @returns {Int16Array} the row of the company in each seat, seat by seat for each day
 */
export function seatGiants({ count, rows, heft }, seats) {
  const plan = new Int16Array(count * seats);
  let sitting = [];
  for (let day = 0; day < count; day++) {
    const biggest = rows.map((row) => ({ row, w: heft(row, day) })).sort((a, b) => b.w - a.w).slice(0, seats);
    if (!day) sitting = biggest.map((b) => b.row);
    else {
      const waiting = biggest.filter((b) => !sitting.includes(b.row));
      for (const next of waiting) {
        let least = 0;
        for (let k = 1; k < seats; k++) if (heft(sitting[k], day) < heft(sitting[least], day)) least = k;
        if (next.w > heft(sitting[least], day) * EDGE) sitting[least] = next.row;
      }
    }
    plan.set(sitting, day * seats);
  }
  return plan;
}

/** Percent change of a company between one close and the next, or NaN without both. */
export const dayMove = (grown, row, day) => (day > 0 ? (grown(row, day) / grown(row, day - 1) - 1) * 100 : NaN);

/** Rests around each close, where the number is real, and moves in between. */
const ease = (t) => {
  const u = Math.min(1, Math.max(0, (t - 0.2) / 0.6));
  return u * u * (3 - 2 * u);
};

/**
 * A seat at any moment: who is in it, how big they are and how far they have moved. It rests on the real
 * number at each close and glides in between.
 */
export function atSeat({ count, heft, grown }, plan, seat, day) {
  const seats = plan.length / count;
  const i = Math.min(count - 1, Math.max(0, Math.floor(day)));
  const j = Math.min(count - 1, i + 1);
  const u = ease(day - i);
  const [a, b] = [plan[i * seats + seat], plan[j * seats + seat]];
  const move = (row, d) => dayMove(grown, row, d) || 0;
  if (a === b) return { row: a, heft: heft(a, i) * (1 - u) + heft(a, j) * u, move: move(a, i) * (1 - u) + move(a, j) * u, here: 1 };
  // Someone leaves the ten and someone else takes the seat: one shrinks away, the other grows.
  return u < 0.5 ? { row: a, heft: heft(a, i), move: move(a, i), here: 1 - 2 * u } : { row: b, heft: heft(b, j), move: move(b, j), here: 2 * u - 1 };
}
