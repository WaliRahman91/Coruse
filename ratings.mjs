// Chance (in %) of each rating, per type of course.
export const PROFILES = {
  normal: { 'HIGHLY SATISFIED': 15, 'SATISFIED': 65, 'NEUTRAL': 10, 'DISSATISFIED': 7, 'HIGHLY DISSATISFIED': 3 },
  good: { 'HIGHLY SATISFIED': 60, 'SATISFIED': 35, 'NEUTRAL': 5 },
  poor: { 'SATISFIED': 15, 'NEUTRAL': 30, 'DISSATISFIED': 40, 'HIGHLY DISSATISFIED': 15 },
};

export function pick(profile, rnd = Math.random) {
  let r = rnd() * 100;
  for (const [label, weight] of Object.entries(PROFILES[profile])) {
    if ((r -= weight) < 0) return label;
  }
  throw new Error('weights must add up to 100');
}
