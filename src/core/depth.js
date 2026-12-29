/** How far down, or up, the ride has come: the falls and the climbs between its turning points. */

const level = (percent) => 1 + percent / 100;

/** Percent change between two heights that are themselves percent changes from the start. */
export const between = (from, to) => (level(to) / level(from) - 1) * 100;

/**
 * Splits a line into falls and climbs. A new one begins once the line has turned by `turn` percent, and is
 * then counted from the highest or lowest close itself.
 * @param {number[]} values percent change since the start, at each close
 * @param {number} turn
 * @returns {{from: number, to: number, up: boolean}[]}
 */
export function legs(values, turn) {
  const points = [0];
  let way = 0;
  let [high, low] = [0, 0];
  values.forEach((v, day) => {
    if (way >= 0 && v > values[high]) high = day;
    if (way <= 0 && v < values[low]) low = day;
    if (way >= 0 && between(values[high], v) <= -turn) {
      points.push(high);
      way = -1;
      low = day;
    } else if (way <= 0 && between(values[low], v) >= turn) {
      points.push(low);
      way = 1;
      high = day;
    }
  });
  points.push(way < 0 ? low : high, values.length - 1);
  const turns = [...new Set(points)].sort((a, b) => a - b);
  return turns.slice(1).map((to, i) => ({ from: turns[i], to, up: values[to] >= values[turns[i]] }));
}

/** The fall or climb a day belongs to. A turning point belongs to the one it ends. */
export const legAt = (list, day) => list.find((leg) => day > leg.from && day <= leg.to) ?? null;

/**
 * Where the line first passes each round number of percent from the last turning point.
 * @param {{at: (day: number) => number}} line the smooth line the track follows
 */
export function milestones(line, leg, step) {
  const start = line.at(leg.from);
  const marks = [];
  let next = step;
  for (let day = leg.from; day <= leg.to + 1e-9; day += 0.02) {
    const change = between(start, line.at(Math.min(day, leg.to))) * (leg.up ? 1 : -1);
    while (change >= next) {
      marks.push({ day: Math.min(day, leg.to), change: leg.up ? next : -next });
      next += step;
    }
  }
  return marks;
}
