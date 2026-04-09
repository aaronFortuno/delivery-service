import type { Checkpoint, Mission, POI } from '@delivery/shared';
import { DEFAULT_CHECKPOINTS, DEFAULT_TIME_LIMIT, CHECKPOINT_RADIUS } from '@delivery/shared';
import { distance } from '@delivery/shared';

/**
 * Generate a mission with N checkpoints from available POIs.
 * Algorithm: pick geographically distributed POIs to force interesting route decisions.
 * The order of visit is FREE — players choose which checkpoint to go to first.
 */
export function generateMission(
  pois: POI[],
  numCheckpoints: number = DEFAULT_CHECKPOINTS,
  timeLimit: number = DEFAULT_TIME_LIMIT,
): Mission {
  if (pois.length === 0) {
    console.warn('No POIs available for mission generation');
    return { checkpoints: [], timeLimit };
  }

  const count = Math.min(numCheckpoints, pois.length);
  const selected = selectDistributedPOIs(pois, count);

  const checkpoints: Checkpoint[] = selected.map((poi, i) => ({
    index: i,
    name: poi.name,
    position: { x: poi.position.x, y: poi.position.y },
    radius: CHECKPOINT_RADIUS,
  }));

  console.log(`Mission generated: ${checkpoints.length} checkpoints from ${pois.length} POIs`);
  for (const cp of checkpoints) {
    console.log(`  ${cp.index}: "${cp.name}" at (${cp.position.x.toFixed(0)}, ${cp.position.y.toFixed(0)})`);
  }

  return { checkpoints, timeLimit };
}

/**
 * Select N POIs that are well-distributed geographically.
 * Greedy algorithm: start with the POI furthest from center,
 * then iteratively pick the POI that maximizes minimum distance
 * to all already-selected POIs.
 */
function selectDistributedPOIs(pois: POI[], count: number): POI[] {
  if (pois.length <= count) return [...pois];

  const selected: POI[] = [];
  const used = new Set<number>();

  // Start with the POI furthest from (0,0)
  let bestIdx = 0;
  let bestDist = 0;
  for (let i = 0; i < pois.length; i++) {
    const d = Math.abs(pois[i].position.x) + Math.abs(pois[i].position.y);
    if (d > bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  selected.push(pois[bestIdx]);
  used.add(bestIdx);

  // Iteratively pick the POI that maximizes minimum distance to selected set
  while (selected.length < count) {
    let bestCandidate = -1;
    let bestMinDist = -1;

    for (let i = 0; i < pois.length; i++) {
      if (used.has(i)) continue;

      // Find minimum distance from this candidate to all selected POIs
      let minDist = Infinity;
      for (const sel of selected) {
        const d = distance(pois[i].position, sel.position);
        if (d < minDist) minDist = d;
      }

      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestCandidate = i;
      }
    }

    if (bestCandidate === -1) break;
    selected.push(pois[bestCandidate]);
    used.add(bestCandidate);
  }

  return selected;
}
