/** A point on the road of its trip, as match.ts places it. */
export type Placed = {
  /** When the phone was there. Milliseconds since 1970. */
  at: number;
  /** Metres from the start of the route's shape, in both directions. */
  along: number;
  /** Metres from the road. */
  off: number;
  accuracyM: number;
  /** Metres per second. Null when the phone cannot tell. */
  speed: number | null;
};

/** Where one rider last was. */
export type Rider = {
  at: number;
  along: number;
  speed: number;
  accuracyM: number;
  trust: number;
  /** The furthest along the trip so far, so many small steps back count together. */
  furthest: number;
  doubt?: Doubt;
};

/** Points that contradict the rider's place. If they agree with each other, that place was wrong. */
type Doubt = { from: number; count: number; at: number; along: number; accuracyM: number };

export type Verdict = 'ok' | 'late' | 'offRoad' | 'backwards' | 'tooFast';

const OFF_ROAD_M = 80;
const BACKWARDS_M = 150;
/** 90 km/h. No bus drives faster on a hill road. */
export const TOP_SPEED = 25;

const BELIEVED_AFTER = 3;
/** A phone on a bus the other way agrees with itself too, but never gets further. */
const BELIEVED_FORWARD_M = 50;

/** Outbound follows the shape, inbound comes back. */
export type Sign = 1 | -1;

/** Takes in a rider's next point: whether to believe it, and where that puts the rider. */
export function follow(
  before: Rider | undefined,
  point: Placed,
  trust: number,
  sign: Sign,
): { verdict: Verdict; rider?: Rider } {
  if (point.off > OFF_ROAD_M) return { verdict: 'offRoad', rider: before };
  // The phone itself says it moves faster than any bus here: a mock-location app, or a car.
  if (point.speed !== null && point.speed > TOP_SPEED) return { verdict: 'tooFast', rider: before };
  if (!before) return { verdict: 'ok', rider: settle(point, trust, point.speed ?? 0) };
  // From before a place that is already known. True, but no news.
  if (point.at <= before.at) return { verdict: 'late', rider: before };

  const forward = (point.along - before.along) * sign;
  const backwards = (point.along - before.furthest) * sign < -BACKWARDS_M;
  if (!backwards && !tooFast(before, point)) {
    const speed = point.speed ?? Math.max(forward, 0) / seconds(before, point);
    const rider = settle(point, trust, speed);
    rider.furthest = sign * Math.max(sign * before.furthest, sign * point.along);
    return { verdict: 'ok', rider };
  }

  const doubt = doubted(before.doubt, point);
  const believed =
    doubt.count >= BELIEVED_AFTER && (doubt.along - doubt.from) * sign >= BELIEVED_FORWARD_M;
  if (believed) return { verdict: 'ok', rider: settle(point, trust, point.speed ?? 0) };
  return { verdict: backwards ? 'backwards' : 'tooFast', rider: { ...before, doubt } };
}

const settle = ({ at, along, accuracyM }: Placed, trust: number, speed: number): Rider => ({
  at,
  along,
  speed: Math.min(speed, TOP_SPEED),
  accuracyM,
  trust,
  furthest: along,
});

function doubted(before: Doubt | undefined, point: Placed): Doubt {
  const { at, along, accuracyM } = point;
  const agrees = before && at > before.at && !tooFast(before, point);
  return agrees
    ? { from: before.from, count: before.count + 1, at, along, accuracyM }
    : { from: along, count: 1, at, along, accuracyM };
}

type Spot = Pick<Placed, 'at' | 'along' | 'accuracyM'>;

const seconds = (a: Spot, b: Spot) => (b.at - a.at) / 1000;

/** Both places may be off by their accuracy, which over a few seconds looks like speed. */
const tooFast = (a: Spot, b: Spot) =>
  Math.abs(b.along - a.along) > seconds(a, b) * TOP_SPEED + a.accuracyM + b.accuracyM;
