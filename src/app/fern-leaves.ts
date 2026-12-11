// Which leaves of the frond are withered, shared by the live fern and its still fallback.

// leaves that read well as withered, best spread first (indices run base to tip, alternating sides)
const WITHERED_ORDER = [27, 14, 21, 9, 2, 33, 17, 5];
export const MAX_WITHERED = 6;

export function witheredLeaves(n: number) {
  return WITHERED_ORDER.slice(0, Math.max(0, Math.min(n, MAX_WITHERED))).sort((a, b) => a - b);
}
