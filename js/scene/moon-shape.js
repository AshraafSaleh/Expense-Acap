/** The outline of the moon's lit part, in a drawing of 200 by 200. */

export const MIDDLE = 100;
export const RADIUS = 96;

/**
 * Outlines the lit part. The curved edge is half an ellipse, exactly as on the real moon,
 * which makes the lit area equal to share.
 */
export function litOutline(share) {
  const lit = Math.min(1, Math.max(0, share));
  const edge = RADIUS * Math.abs(1 - 2 * lit);
  const bulge = lit > 0.5 ? 0 : 1;
  const top = `${MIDDLE} ${MIDDLE - RADIUS}`;
  const bottom = `${MIDDLE} ${MIDDLE + RADIUS}`;
  return `M${top}A${RADIUS} ${RADIUS} 0 0 0 ${bottom}A${edge.toFixed(2)} ${RADIUS} 0 0 ${bulge} ${top}Z`;
}
