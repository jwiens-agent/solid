# Owner guide: T32 F1 order-independent Snap selection to grid

**What changed:** Walls less than 0.5 mm apart count as one shared wall. When such a wall sat near a grid midpoint, "Snap selection to grid" could land on different lines depending on which room or surface you clicked first. It now always uses the set's lowest wall as reference, so the result is the same in any order.

**Check:** two rooms A (x 0 to 4.4998) and B (x 4.5002 to 7.5002), grid 1 m. Select A then B, snap; undo; select B then A, snap. Both give the shared wall at 4 m, still shared. A second snap does nothing.

**Files:** `src/model/gridSnap.ts` (reference member in `planSnap`), `src/features/gridSnap/t32.f1.test.ts` (regression).

**Limits:** the 0.4 mm gap inside a shared set is kept, not closed. No UI changes; e2e unchanged.
