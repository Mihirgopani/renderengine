export type EasingFunction = (t: number) => number;

export const EASING_FUNCTIONS: Record<string, EasingFunction> = {
  linear: (t) => t,

  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => t * (2 - t),
  easeInOutQuad: (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),

  easeInCubic: (t) => t * t * t,
  easeOutCubic: (t) => {
    const t1 = t - 1;
    return t1 * t1 * t1 + 1;
  },
  easeInOutCubic: (t) =>
    t < 0.5 ? 4 * t * t * t : (t - 1) * (2 * t - 2) * (2 * t - 2) + 1,

  easeInBack: (t) => {
    const s = 1.70158;
    return t * t * ((s + 1) * t - s);
  },
  easeOutBack: (t) => {
    const s = 1.70158;
    const t1 = t - 1;
    return t1 * t1 * ((s + 1) * t1 + s) + 1;
  },
  easeInOutBack: (t) => {
    const s = 1.70158 * 1.525;
    const t2 = t * 2;
    if (t2 < 1) {
      return 0.5 * (t2 * t2 * ((s + 1) * t2 - s));
    }
    const t3 = t2 - 2;
    return 0.5 * (t3 * t3 * ((s + 1) * t3 + s) + 2);
  },

  spring: (t) => {
    // Deterministic overshoot and settle
    if (t >= 1) return 1;
    if (t <= 0) return 0;
    return 1 - Math.exp(-6 * t) * Math.cos(7 * Math.PI * t);
  },
};

export function getEasing(name?: string): EasingFunction {
  if (!name || !EASING_FUNCTIONS[name]) {
    return EASING_FUNCTIONS.easeOutCubic;
  }
  return EASING_FUNCTIONS[name];
}
