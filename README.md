# Stock Market Roller Coaster 2026

**Ride the 2026 stock market.** The S&P 500 is one track. The same companies, all counted equally, are the other. Watch the year from the side, or zoom in until you are in the front seat.

### [Take The Ride](https://mannp09.github.io/stock-market-roller-coaster/)

![A train of riders on the blue S&P 500 track in November 2026, with the ten biggest companies as balls beside it, green over the line and red under it](preview.png)

Through December 24, 2026, the S&P 500 was up 8.6%. Count every company the same and it was up 13.7%. In early October the S&P 500 was the one in front, by 4 points. This page lets you ride both, then shows which companies pulled them apart.

## The Ride

- **One zoom does everything.** Scroll, pinch or use the slider. It goes from the whole year, to a week of track, to behind the train, to the front seat, with no cuts.
- **Start anywhere.** Tap a day on the track or drag the timeline, then press play.
- **Switch tracks.** Ride the S&P 500 or Equal Weight and see the other one go by.
- **500 companies beside you.** Each trail is one company, at the height of its own change. Tap one to follow it.
- **News on the way.** Fifteen signs stand on the day the market could first react, each with its source.
- **The giants ride beside you.** The ten biggest companies are balls next to the train. Height is the move that day, size is the share of the index, green is up and red is down.
- **Feel how deep it is.** A red wall beside every fall reaches up to the high it began from. A green one beside every climb reaches down to the low. The number at the top tells you how far you have come.
- **Pause and look around.** Drag to turn all the way round, up at the hill behind you or down at the ground. Press play and you face forward again. Sound is there if you want it.

Height is real: the track passes through every daily close and never goes above or below the two closes around it. The bends to the left and right are only for fun. When a ball moves more than 12% in a day, all the balls are drawn to a smaller scale so everyone fits. A fall or a climb is counted from its highest or lowest close, once the track has turned by 5%.

| Key | Does |
|---|---|
| Space | Play or pause |
| Left, Right | One day back or forward, five with Shift |
| + and - | Zoom |
| 1, 2, 3 | Side, chase, front seat |
| A, D, W, S | Turn your head, and 0 faces forward |
| Home, End | First day, last day |

## Why The Tracks Split

- **Move the balance point.** Every company sits on a beam at its own change. Slide from By Size to Equal and the balance moves from one index to the other.
- **Ten companies against the rest.** The ten biggest began the year as 41% of the S&P 500 and added 0.8 of its 8.6 points.
- **Two different mixes.** What counting by size does to each sector.
- **Who pushed them apart.** The companies that helped each side, in points. Nvidia and Apple pushed almost equally hard, in opposite directions.
- **Every company.** All 523 that were in the index during the year, with search, sorting and sectors.

Everything can be seen for the whole year or for one part of it: the spring drop, the climb, the fall and the rebound.

## The Data

| What | From |
|---|---|
| Which companies, and their weights each day | The holdings the [iShares Core S&P 500 ETF](https://www.ishares.com/us/products/239726/ishares-core-sp-500-etf) publishes every day |
| Closing prices, adjusted for splits and spin-offs | Yahoo Finance |
| Both indexes, `^GSPC` and `^SPXEW` | Yahoo Finance |

A company moves an index by its weight the night before, times its own move. Added up for every company and every day, that has to give back the real index. It does: the S&P 500 stays within 0.03 points all year, and equal weight within 0.11. The build stops if it does not.

- Changes leave out dividends, the way the index is quoted in the news. With dividends, SPY returned 9.8% and RSP 15.5%. Those are the funds that follow the two indexes.
- Two share classes of one company count as one company.
- Equal weight is set back to equal each quarter, the way the index does it.
- The repo holds percentage changes and weights, not prices.

Rebuild it with Python 3, no packages and no key:

```sh
npm run data
```

**What it does not show:** cause. The news on a sign is what was reported that day, and many things move a market at once. This is history, for education. It is not investment advice.

## Run It

```sh
git clone https://github.com/mannp09/stock-market-roller-coaster.git
cd stock-market-roller-coaster
npx serve .
npm test
```

Plain JavaScript modules and [three.js](https://threejs.org), which is included. No framework, no build step.

```
src/core/     the numbers, the shape of the track and the zoom, with no page
src/content/  the news, with sources
src/view/     everything you see
src/main.js   connects them
data/         two files, rebuilt by scripts/build_data.py
```

| File | Job |
|---|---|
| [`src/core/market.js`](src/core/market.js) | Reads the data and works out who moved each index |
| [`src/core/track.js`](src/core/track.js) | Turns closes into a track |
| [`src/core/giants.js`](src/core/giants.js) | Who the biggest companies are each day, and their moves |
| [`src/core/depth.js`](src/core/depth.js) | Falls and climbs, and how far each has come |
| [`src/core/zoom.js`](src/core/zoom.js) | One number from the whole year to the front seat |
| [`src/view/rig.js`](src/view/rig.js) | The camera |
| [`src/view/stage.js`](src/view/stage.js) | The 3D scene, and every way to touch it |
| [`src/view/balls.js`](src/view/balls.js) | The balls beside the train |
| [`src/view/walls.js`](src/view/walls.js) | The walls that show the depth |
| [`src/view/balance.js`](src/view/balance.js) | The beam |
| [`src/content/events.js`](src/content/events.js) | The news and its sources |
| [`scripts/build_data.py`](scripts/build_data.py) | Downloads, checks and packs the data |

The tests rebuild both indexes from the companies on every day, compare the closes with published ones, and check each claim the news signs make about the numbers.

## License

Code is [MIT](LICENSE) © Mann Patel. three.js is [MIT](vendor/three/LICENSE). The Manrope typeface is under the [SIL Open Font License](fonts/OFL.txt). Market data belongs to its sources, and the S&P 500 and S&P 500 Equal Weight Index are products of S&P Dow Jones Indices.
