import type { Fix } from '../fixes';
import { runningShare } from '../share';
import { startSharing, takeFixes, type NewShare } from '../sharing';

import type { TrackPoint } from './gpx';
import { FIX_EVERY_MS, fixesOf } from './track';

let timer: ReturnType<typeof setTimeout> | undefined;

/** Shares a recorded trip as if the phone were on that bus now. Only while the app is open. */
export async function startReplay(
  trip: Omit<NewShare, 'replay'>,
  track: TrackPoint[],
  speed: number,
) {
  clearTimeout(timer);
  const problem = await startSharing({ ...trip, replay: true });
  if (!problem) play(fixesOf(track, speed, Date.now()), FIX_EVERY_MS / speed);
  return problem;
}

function play(fixes: Fix[], every: number) {
  const startedAt = runningShare()?.startedAt;
  let next = 0;
  const step = () => {
    const share = runningShare();
    if (!share?.replay || share.startedAt !== startedAt) return;
    const fix = fixes[next];
    if (!fix) return;
    if (!share.paused) {
      next += 1;
      // Not waited for: a slow network must not slow the bus down.
      void takeFixes([fix], 'replay');
    }
    timer = setTimeout(step, every);
  };
  step();
}
