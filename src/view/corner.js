/** From the side the news card goes to the corner where it covers the least track, and never the two dots. */
export function corner(card, { rig, tracks }, { day, busy }) {
  const [w, h] = [card.offsetWidth, card.offsetHeight];
  const phone = rig.width <= 760;
  const edge = phone ? 12 : 22;
  const bottom = rig.height - rig.pads.bottom - h - 10;
  const top = rig.pads.top + 10;
  const right = rig.width - w - edge;
  const spots = { 'bottom left': [edge, bottom], 'bottom right': [right, bottom], 'top left': [edge, top], 'top right': [right, top] };
  const lines = ['size', 'equal'].map((kind) => tracks[kind].track);
  const at = (track, d) => {
    const p = track.at(d);
    return rig.project(p.x, p.y, p.z);
  };
  const inside = (p, [x, y], more) => p.x > x - more && p.x < x + w + more && p.y > y - more && p.y < y + h + more;
  const cost = (name) => {
    const spot = spots[name];
    let sum = busy && name === 'bottom right' ? 500 : 0; // the company you follow is there
    for (const track of lines) {
      const dot = at(track, day);
      // The dot, and its name and number to the right of it.
      if ([0, phone ? 0 : 80, phone ? 0 : 160].some((dx) => inside({ x: dot.x + dx, y: dot.y }, spot, 26))) sum += 1000;
      for (let i = 0; i <= 160; i++) if (inside(at(track, (i / 160) * track.last), spot, 8)) sum += 1;
    }
    return sum;
  };
  const names = Object.keys(spots).filter((name) => !phone || name.endsWith('left'));
  const now = card.dataset.spot;
  if (names.includes(now) && cost(now) < 500) return now;
  return names.reduce((best, name) => (cost(name) < cost(best) ? name : best));
}
