/**
 * One zoom runs through everything: 0 is the whole year from the side, SIDE is a couple of weeks from the
 * side, CHASE is behind the train and 1 is the front seat.
 */
export const SIDE = 0.5;
export const CHASE = 0.8;
export const NEAR = 84; // units of height on screen at SIDE
export const VIEWS = { side: 0, chase: CHASE, seat: 1 };

const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));
const ease = (t) => t * t * (3 - 2 * t);
const between = (a, b, t) => a * Math.pow(b / a, t); // even steps of size, not of distance

/**
 * @param {number} zoom 0 to 1
 * @param {{aspect: number, days: number, tall: number, unit: number}} view shape of the window, days in the
 *   year, height of the year in units, and units of track in a day
 */
export function frame(zoom, { aspect, days, tall, unit }) {
  const near = NEAR;
  const u = clamp(zoom / SIDE);
  const height = between(tall, near, u);
  const closest = Math.min(days, (near * aspect) / unit);
  const span = between(days, closest, u); // days across the window
  return {
    height,
    span,
    squeeze: (height * aspect) / (span * unit), // how much the year is pressed together sideways
    swing: ease(clamp((zoom - SIDE) / (CHASE - SIDE))),
    board: ease(clamp((zoom - CHASE) / (1 - CHASE))),
  };
}

/** The view a zoom belongs to, for the buttons. */
export const viewAt = (zoom) => (zoom < 0.62 ? 'side' : zoom < 0.93 ? 'chase' : 'seat');

/** Days a second. The whole year from the side goes by quickly, the front seat takes its time. */
export const pace = (zoom) => between(9, 1.7, clamp(zoom / CHASE));
