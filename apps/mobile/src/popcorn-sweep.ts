// How a broom pushes a heap of popcorn away. Like a flight, it is calculated at once and only played
// afterwards. Lengths, times and axes are those of popcorn-throw.ts.

import { durationOf, framesPerSecond, gravity, type Piece, poseAt } from "./popcorn-throw.ts";

const stepsPerFrame = 2;
const secondsPerStep = 1 / (framesPerSecond * stepsPerFrame);

// How long the usher takes for the whole way, whatever its length.
export const sweepSeconds = 4.6;
// The usher pushes the broom again and again, but never so hard that it moves backwards afterwards.
const strokesPerSecond = 1.25;
const lurch = 0.05;
const strokeLength = 0.13;
// From the middle of the usher to the front of the bristles, and how far the broom leans back.
const broomReach = 0.72;
const broomLean = 0.5;
// At the end of the space that is swept, everything fades away over this distance.
export const fadeLength = 0.4;
// The usher starts and ends so far beyond the space that is swept, and is not to be seen there.
const margin = 1.2;
const usherFadeLength = 0.5;

const bucketRadius = 0.56;
const bucketHeight = 0.95;
const maxDepth = 0.95;
// A piece starts to move when one that it touches has moved so far.
const shove = 0.03;
const touch = 0.03;

export type Way = { left: number; right: number };

// How far the broom is pushed forward, from -1 to 1.
export function strokeAt(time: number): number {
  "worklet";
  return Math.sin(2 * Math.PI * strokesPerSecond * time);
}

// Where the middle of the usher is.
export function usherAt({ left, right }: Way, time: number): number {
  "worklet";
  const speed = (right - left + 2 * margin) / sweepSeconds;
  return left - margin + speed * time + lurch * strokeAt(time);
}

export function usherOpacityAt(way: Way, time: number): number {
  "worklet";
  const x = usherAt(way, time);
  const toNearerEnd = Math.min(x - (way.left - margin), way.right + margin - x);
  return Math.min(Math.max(toNearerEnd / usherFadeLength, 0), 1);
}

type Lying = { piece: Piece; path: readonly number[] };

export type Swept<Shown> = {
  shown: Shown;
  // In the format of a flight.
  path: number[];
  startsAt: number;
  isBehindBucket: boolean;
};

type Body<Shown> = {
  shown: Shown;
  x: number;
  y: number;
  z: number;
  oldX: number;
  oldY: number;
  oldZ: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  radius: number;
  // Some pieces lie flatter than a ball.
  floor: number;
  start: { x: number; y: number; z: number };
  // How close it was to the others at the start. In a heap, pieces lie closer than two balls could.
  gaps: number[];
  index: number;
  isAwake: boolean;
  hasMoved: boolean;
  isGone: boolean;
  startFrame: number;
  // Where it passes the bucket decides whether it is behind it. Elsewhere nobody can tell.
  zAtBucket: number;
  path: number[];
};

function toBodies<Shown extends Lying>(lying: readonly Shown[]): Body<Shown>[] {
  const places = lying.map((shown) => ({
    shown,
    ...poseAt(shown.path, durationOf(shown.path)),
    radius: 0.2 * shown.piece.size,
  }));
  return places.map((place, index) => {
    const { x, y, z, angle, radius } = place;
    return {
      ...place,
      oldX: x,
      oldY: y,
      oldZ: z,
      vx: 0,
      vy: 0,
      vz: 0,
      floor: Math.min(radius, y),
      start: { x, y, z },
      gaps: places.map((other) =>
        Math.min(radius + other.radius, Math.hypot(other.x - x, other.y - y, other.z - z)),
      ),
      index,
      isAwake: false,
      hasMoved: false,
      isGone: false,
      startFrame: 0,
      zAtBucket: z,
      path: [x, y, z, angle],
    };
  });
}

// Two pieces that touch push each other apart. In a heap that moves, nobody sees that they are balls
// here.
function pushApart(a: Body<unknown>, b: Body<unknown>) {
  const gap = a.gaps[b.index] ?? 0;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const squared = dx * dx + dy * dy + dz * dz;
  if (squared > (gap + touch) * (gap + touch) || squared < 1e-6) {
    return;
  }
  if (a.hasMoved || b.hasMoved) {
    a.isAwake = true;
    b.isAwake = true;
  }
  const distance = Math.sqrt(squared);
  if (distance > gap || !(a.isAwake && b.isAwake)) {
    return;
  }
  const push = (0.5 * (gap - distance)) / distance;
  a.x -= dx * push;
  a.y -= dy * push;
  a.z -= dz * push;
  b.x += dx * push;
  b.y += dy * push;
  b.z += dz * push;
}

function goAroundBucket(body: Body<unknown>) {
  const distance = Math.hypot(body.x, body.z);
  const wall = bucketRadius + body.radius / 2;
  if (body.y < bucketHeight && distance < wall && distance > 0.001) {
    body.x *= wall / distance;
    body.z *= wall / distance;
  }
}

// Pushes everything that lies on the way over its right end.
export function sweepAway<Shown extends Lying>(lying: readonly Shown[], way: Way): Swept<Shown>[] {
  const bodies = toBodies(lying);
  let moving = [...bodies];

  for (let frame = 1; moving.length > 0 && frame < sweepSeconds * framesPerSecond; frame++) {
    for (let step = 1; step <= stepsPerFrame; step++) {
      const time = (frame - 1 + step / stepsPerFrame) / framesPerSecond;
      const broom = usherAt(way, time) + broomReach + strokeLength * strokeAt(time);
      for (const body of moving) {
        const edge = broom - broomLean * body.y + body.radius;
        body.isAwake ||= body.x < edge;
        if (!body.isAwake) {
          continue;
        }
        body.oldX = body.x;
        body.oldY = body.y;
        body.oldZ = body.z;
        body.vy -= gravity * secondsPerStep;
        body.x = Math.max(body.x + body.vx * secondsPerStep, edge);
        body.y += body.vy * secondsPerStep;
        body.z += body.vz * secondsPerStep;
      }

      // Sorted from left to right, so that only neighbours have to be compared.
      moving.sort((a, b) => a.x - b.x);
      for (let i = 0; i < moving.length; i++) {
        const a = moving[i];
        for (let j = i + 1; a && j < moving.length; j++) {
          const b = moving[j];
          if (!b || b.x - a.x > 0.36) {
            break;
          }
          pushApart(a, b);
        }
      }

      for (const body of moving) {
        if (!body.isAwake) {
          continue;
        }
        goAroundBucket(body);
        body.z = Math.min(Math.max(body.z, -maxDepth), maxDepth);
        const isOnFloor = body.y <= body.floor;
        body.y = Math.max(body.y, body.floor);
        // Rubbing on the floor and on each other slows them down.
        const grip = (isOnFloor ? 0.9 : 0.97) / secondsPerStep;
        body.vx = (body.x - body.oldX) * grip;
        body.vy = Math.min((body.y - body.oldY) / secondsPerStep, 2.5);
        body.vz = (body.z - body.oldZ) * grip;
        // It rolls, but slides a little as well.
        body.angle -= (0.6 * (body.x - body.oldX)) / body.radius;
        body.hasMoved ||=
          Math.abs(body.x - body.start.x) +
            Math.abs(body.y - body.start.y) +
            Math.abs(body.z - body.start.z) >
          shove;
      }
    }
    for (const body of moving) {
      if (body.isAwake) {
        body.startFrame ||= frame;
        body.path.push(body.x, body.y, body.z, body.angle);
        if (body.x < 0) {
          body.zAtBucket = body.z;
        }
        body.isGone = body.x > way.right + fadeLength;
      }
    }
    moving = moving.filter((body) => !body.isGone);
  }
  return bodies.map(({ shown, path, startFrame, zAtBucket }) => ({
    shown,
    path,
    startsAt: (startFrame - 1) / framesPerSecond,
    isBehindBucket: zAtBucket < 0,
  }));
}
