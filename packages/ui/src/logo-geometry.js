// Geometry of the Frostride mark: a six-armed snowflake made of round-capped
// strokes. Shared by the React logo and the icon generator script.
// Coordinates are in a 100 x 100 box centred on (50, 50).

export const MARK_STROKE = 7.5;

export function markSegments() {
  const segs = [];
  const arm = 33;
  const branchAt = 20;
  const branchLen = 10;
  for (let i = 0; i < 6; i++) {
    const a = ((90 + i * 60) * Math.PI) / 180;
    const tip = [50 + arm * Math.cos(a), 50 - arm * Math.sin(a)];
    segs.push([[50, 50], tip]);
    const p = [50 + branchAt * Math.cos(a), 50 - branchAt * Math.sin(a)];
    for (const s of [-1, 1]) {
      const b = a + (s * 45 * Math.PI) / 180;
      segs.push([p, [p[0] + branchLen * Math.cos(b), p[1] - branchLen * Math.sin(b)]]);
    }
  }
  return segs;
}

export function markPath() {
  const r = (n) => Math.round(n * 100) / 100;
  return markSegments()
    .map(([a, b]) => `M${r(a[0])} ${r(a[1])}L${r(b[0])} ${r(b[1])}`)
    .join('');
}
