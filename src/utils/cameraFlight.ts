/** A framing of the world: the point at the centre of the screen and how much world is visible across it. */
export type View = { cx: number; cy: number; width: number };

export type Flight = { duration: number; at: (progress: number) => View };

const RHO = Math.SQRT2;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Smooth zoom and pan after van Wijk and Nuij: a long journey pulls back first and
 * then dives in, so the reader keeps their bearings.
 */
export function cameraFlight(from: View, to: View): Flight {
  const dx = to.cx - from.cx;
  const dy = to.cy - from.cy;
  const distance = Math.hypot(dx, dy);
  let length: number;
  let path: (s: number) => View;

  if (distance < 1e-3) {
    length = Math.log(to.width / from.width) / RHO;
    path = (s) => ({ cx: from.cx + (length ? s / length : 1) * dx, cy: from.cy + (length ? s / length : 1) * dy, width: from.width * Math.exp(RHO * s) });
  } else {
    const spread = to.width ** 2 - from.width ** 2;
    const reach = RHO ** 4 * distance ** 2;
    const b0 = (spread + reach) / (2 * from.width * RHO ** 2 * distance);
    const b1 = (spread - reach) / (2 * to.width * RHO ** 2 * distance);
    const r0 = -Math.asinh(b0);
    const r1 = -Math.asinh(b1);
    length = (r1 - r0) / RHO;
    path = (s) => {
      const travelled = (from.width / (RHO ** 2 * distance)) * (Math.cosh(r0) * Math.tanh(RHO * s + r0) - Math.sinh(r0));
      return { cx: from.cx + travelled * dx, cy: from.cy + travelled * dy, width: (from.width * Math.cosh(r0)) / Math.cosh(RHO * s + r0) };
    };
  }

  return {
    duration: Math.min(1100, Math.max(450, Math.abs(length) * 650)),
    at: (progress) => (progress >= 1 ? to : path(ease(Math.max(0, progress)) * length)),
  };
}
