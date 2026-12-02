// v24.43 height of a district footprint for the FPV skyline, by the district builder's rule (map/district.ts):
// the data's storeys if it has them, else 3–5 (6–9 for footprints over 1500 m²), never more than the footprint can
// carry and never more than 14. `r` in [0, 1) stands in for the builder's random draw.
import { GF, FH } from '../storey';

export function skylineHeight(b: { l?: number }, area: number, r: number) {
  const big = area > 1500;
  const lvMax = Math.max(2, Math.floor(Math.sqrt(area) / 1.5) + 1);
  const lv = Math.max(1, Math.min(14, lvMax, b.l || (big ? 6 + Math.floor(r * 4) : 3 + Math.floor(r * 3))));
  return GF + (lv - 1) * FH;
}
