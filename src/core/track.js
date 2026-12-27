/** The shape of the ride. Height is data and passes through every close. The bends are only for fun. */

export const DAY = 20; // units of track for each trading day
export const PERCENT = 5; // units of height for each percent
export const FLOOR = -15 * PERCENT; // the ground
const APART = 15; // between the two tracks

/**
 * A smooth line through every close that never goes past one (Fritsch and Carlson, 1980), so the highest
 * and lowest points of the ride are real closes.
 * @param {number[]} values
 */
export function smooth(values) {
  const n = values.length;
  const step = values.slice(1).map((v, i) => v - values[i]);
  const slope = values.map((_, i) => {
    if (i === 0) return step[0];
    if (i === n - 1) return step[n - 2];
    const [a, b] = [step[i - 1], step[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  const place = (day) => {
    const t = Math.min(Math.max(day, 0), n - 1);
    const i = Math.min(Math.floor(t), n - 2);
    return [i, t - i];
  };
  return {
    at(day) {
      const [i, u] = place(day);
      const v = 1 - u;
      return values[i] * (1 + 2 * u) * v * v + slope[i] * u * v * v + values[i + 1] * u * u * (3 - 2 * u) - slope[i + 1] * u * u * v;
    },
    slope(day) {
      const [i, u] = place(day);
      return 6 * u * (1 - u) * (values[i + 1] - values[i]) + slope[i] * (1 - u) * (1 - 3 * u) + slope[i + 1] * u * (3 * u - 2);
    },
  };
}

/** Sideways bends, in units, and how fast they turn for each day. */
export function bend(day) {
  const a = day / 14;
  const b = day / 6.1;
  return { z: 46 * Math.sin(a) + 17 * Math.sin(b + 1), turn: (46 / 14) * Math.cos(a) + (17 / 6.1) * Math.cos(b + 1), curve: -(46 / 196) * Math.sin(a) - (17 / 37.21) * Math.sin(b + 1) };
}

/** Where a track is on a day, which way it points and how far it leans into the bend. */
export function layTrack(values, kind) {
  const line = smooth(values);
  const side = kind === 'size' ? 0 : -APART;
  return {
    kind,
    last: values.length - 1,
    percent: (day) => line.at(day),
    at(day) {
      const { z, turn, curve } = bend(day);
      return { x: day * DAY, y: line.at(day) * PERCENT, z: z + side, dx: DAY, dy: line.slope(day) * PERCENT, dz: turn, lean: Math.max(-0.42, Math.min(0.42, curve * 0.62)) };
    },
  };
}

/** Each company's trail runs beside the tracks. The biggest companies are the closest. */
export function lane(rank, total) {
  const side = rank % 2 ? -1 : 1;
  const away = 26 + 330 * Math.pow(rank / total, 0.8);
  return side * away - APART / 2;
}
