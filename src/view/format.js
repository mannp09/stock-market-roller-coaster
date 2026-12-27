const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const signed = (v, digits = 1) => {
  const text = Math.abs(v).toFixed(digits);
  return Number(text) === 0 ? text : `${v < 0 ? '−' : '+'}${text}`;
};
export const percent = (v, digits = 1) => `${signed(v, digits)}%`;
export const points = (v, digits = 1) => `${signed(v, digits)} ${Math.abs(v).toFixed(digits) === (1).toFixed(digits) ? 'point' : 'points'}`;
export const month = (iso) => MONTHS[Number(iso.slice(5, 7)) - 1];
export const date = (iso) => `${month(iso)} ${Number(iso.slice(8))}`;
export const longDate = (iso) => `${date(iso)}, ${iso.slice(0, 4)}`;
/** Red, green, or neither when it rounds to nothing. */
export const tone = (v, digits = 1) => (Number(Math.abs(v).toFixed(digits)) === 0 ? 'flat' : v < 0 ? 'down' : 'up');

/** Make an element. Text always goes in as text, never as HTML. */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}
