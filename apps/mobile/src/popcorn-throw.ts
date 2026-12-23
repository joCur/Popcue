// The flight of popcorn out of its bucket and back. A flight is calculated at once and only played
// afterwards, so that nothing has to be calculated while it is on the screen.
//
// Lengths are in heights of the bucket, times in seconds. x points right, y up and z towards the
// viewer, and the middle of the bucket's base is the origin.

const gravity = 9.81 / 0.17; // For a bucket 17 cm high.
const terminalSpeed = 3 / 0.17; // Popcorn is so light that it falls no faster than about 3 m/s.
const rim = 0.92;
const heapTop = 1.44;
const bottomRadius = 0.5;
const topRadius = 0.65;

const framesPerSecond = 60;
const stepsPerFrame = 4;
const secondsPerStep = 1 / (framesPerSecond * stepsPerFrame);
const valuesPerFrame = 4;

// Where a piece may come to lie, and where it hits the floor for the first time. From there it hops on
// a little.
export type Landing = {
  target: number;
  spread: number;
  left: number;
  right: number;
  depth: number;
};

// What the picture of each piece consists of for a collision: balls with x, y and radius, measured
// from its centre of mass, in the units of the drawing.
const unitsPerHeight = 416;
const pictures: readonly (readonly (readonly [number, number, number])[])[] = [
  [
    [4, 3, 72],
    [-24, -57, 45],
    [-68, -5, 39],
    [-8, 47, 53],
    [68, 27, 38],
    [48, -29, 42],
    [-4, 47, 52],
  ],
  [
    [6, -2, 69],
    [-66, 2, 39],
    [-10, -54, 47],
    [38, 54, 39],
    [66, -10, 39],
    [-58, 38, 31],
    [2, 66, 30],
    [58, -42, 28],
    [-82, 6, 28],
  ],
  [
    [29, 23, 63],
    [-23, -37, 53],
    [-71, -1, 37],
    [73, 51, 33],
    [73, -1, 32],
    [-15, -81, 29],
    [1, 75, 26],
    [-59, -65, 24],
    [13, 7, 63],
  ],
  [
    [0, -4, 73],
    [16, 36, 68],
    [-64, 0, 50],
    [52, -44, 46],
    [-12, -52, 42],
    [-64, -4, 49],
  ],
  [
    [-9, -9, 72],
    [51, -1, 49],
    [-25, 15, 63],
    [3, 59, 33],
    [67, 27, 32],
    [75, -17, 35],
    [-69, 19, 34],
    [-21, -25, 61],
    [7, -41, 47],
  ],
  [
    [3, 0, 64],
    [47, -20, 53],
    [-5, 48, 51],
    [-45, -28, 47],
    [-77, -48, 29],
    [-5, 80, 33],
    [51, -56, 31],
    [-41, 56, 29],
    [-37, -60, 28],
  ],
];

const pictureCount = pictures.length;

export type Piece = { picture: number; size: number; isMirrored: boolean };

type Ball = { x: number; y: number; radius: number };

export type LyingPiece = { x: number; y: number; z: number; reach: number; balls: Ball[] };

export type Flight = {
  piece: Piece;
  // x, y, z and angle of every frame, one after the other.
  path: number[];
  // When the piece starts to fall.
  topAt: number;
};

export type Pose = { x: number; y: number; z: number; angle: number };

type Random = () => number;

function between(random: Random, from: number, to: number): number {
  return from + random() * (to - from);
}

export function anyPiece(random: Random = Math.random): Piece {
  return {
    picture: Math.floor(random() * pictureCount),
    size: between(random, 0.66, 0.8),
    isMirrored: random() < 0.5,
  };
}

// Mostly near the middle, seldom far from it.
function around(random: Random, middle: number, spread: number): number {
  const far = Math.sqrt(-2 * Math.log(1 - random()));
  return middle + spread * far * Math.cos(2 * Math.PI * random());
}

export function durationOf(path: readonly number[]): number {
  return (path.length / valuesPerFrame - 1) / framesPerSecond;
}

export function poseAt(path: readonly number[], seconds: number): Pose {
  "worklet";
  const last = path.length / valuesPerFrame - 1;
  const position = Math.min(Math.max(seconds * framesPerSecond, 0), last);
  const frame = Math.floor(position);
  const next = Math.min(frame + 1, last);
  const read = (value: number) => {
    const from = path[frame * valuesPerFrame + value] ?? 0;
    const to = path[next * valuesPerFrame + value] ?? 0;
    return from + (to - from) * (position - frame);
  };
  return { x: read(0), y: read(1), z: read(2), angle: read(3) };
}

function ballsOf({ picture, size, isMirrored }: Piece): Ball[] {
  const scale = size / unitsPerHeight;
  return (pictures[picture] ?? []).map(([x, y, radius]) => ({
    x: x * scale * (isMirrored ? -1 : 1),
    y: y * scale,
    radius: radius * scale,
  }));
}

function placeAt(piece: Piece, { x, y, z, angle }: Pose): LyingPiece {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const balls = ballsOf(piece).map((ball) => ({
    x: x + ball.x * cos - ball.y * sin,
    y: y + ball.x * sin + ball.y * cos,
    radius: ball.radius,
  }));
  const reach = Math.max(...balls.map((b) => Math.hypot(b.x - x, b.y - y) + b.radius));
  return { x, y, z, reach, balls };
}

export function lie({ piece, path }: Flight): LyingPiece {
  return placeAt(piece, poseAt(path, durationOf(path)));
}

// Follows a piece until it lies still. Gives up on one that leaves the space next to the bucket.
// Pieces turn only in the plane of the screen, because they are pictures.
function follow(
  piece: Piece,
  start: Pose & { vx: number; vy: number; vz: number; spin: number },
  lying: readonly LyingPiece[],
  { left, right, depth: maxDepth }: Landing,
): Flight | null {
  const balls = ballsOf(piece);
  const reach = Math.max(...balls.map((b) => Math.hypot(b.x, b.y) + b.radius));
  const inertia = 0.5 * (reach * 0.8) ** 2;
  const path: number[] = [];
  let { x, y, z, angle, vx, vy, vz, spin } = start;
  let topAt = 0;
  let stillFrames = 0;

  // The piece touches a surface that points along n. The point is at o, minus the radius along n.
  const collide = (
    nx: number,
    ny: number,
    nz: number,
    depth: number,
    ox: number,
    oy: number,
    radius: number,
  ) => {
    const shift = Math.max(0, depth - 0.002) * 0.5;
    x += nx * shift;
    y += ny * shift;
    z += nz * shift;
    const rx = ox - nx * radius;
    const ry = oy - ny * radius;
    const px = vx - spin * ry;
    const py = vy + spin * rx;
    const approach = px * nx + py * ny + vz * nz;
    if (approach >= 0) {
      return;
    }
    const lever = rx * ny - ry * nx;
    // Slow contacts do not bounce, or no piece would ever come to rest.
    const bounce = approach < -1.4 ? 0.36 : 0;
    const push = (-(1 + bounce) * approach) / (1 + (lever * lever) / inertia);
    let jx = push * nx;
    let jy = push * ny;
    let jz = push * nz;
    const tx = px - approach * nx;
    const ty = py - approach * ny;
    const tz = vz - approach * nz;
    const slip = Math.sqrt(tx * tx + ty * ty + tz * tz);
    if (slip > 1e-5) {
      const turn = (rx * ty - ry * tx) / slip;
      const friction = Math.min(0.55 * push, slip / (1 + (turn * turn) / inertia)) / slip;
      jx -= friction * tx;
      jy -= friction * ty;
      jz -= friction * tz;
    }
    vx += jx;
    vy += jy;
    vz += jz;
    spin += (rx * jy - ry * jx) / inertia;
  };

  for (let frame = 0; frame < 5 * framesPerSecond; frame++) {
    path.push(x, y, z, angle);
    const near = topAt
      ? lying.filter((other) => {
          const distance = reach + other.reach + 0.1;
          return Math.abs(other.x - x) < distance && Math.abs(other.y - y) < distance;
        })
      : [];
    let isTouching = false;

    for (let step = 0; step < stepsPerFrame; step++) {
      const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
      const drag = (gravity / terminalSpeed ** 2) * speed * secondsPerStep;
      vx -= drag * vx;
      vy -= drag * vy + gravity * secondsPerStep;
      vz -= drag * vz;
      x += vx * secondsPerStep;
      y += vy * secondsPerStep;
      z += vz * secondsPerStep;
      angle += spin * secondsPerStep;
      if (!topAt && vy < 0) {
        topAt = frame / framesPerSecond;
      }
      if (y > heapTop + reach) {
        continue;
      }
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      for (const ball of balls) {
        const { radius } = ball;
        const ox = ball.x * cos - ball.y * sin;
        const oy = ball.x * sin + ball.y * cos;
        const depth = radius - y - oy;
        if (depth > 0) {
          collide(0, 1, 0, depth, ox, oy, radius);
          isTouching = true;
        }
        // On its way up it is still among the popcorn in the bucket.
        if (!topAt) {
          continue;
        }
        if (y + oy < rim + radius / 2) {
          const bx = x + ox;
          const distance = Math.sqrt(bx * bx + z * z);
          const height = Math.min(Math.max((y + oy) / rim, 0), 1);
          const wall = bottomRadius + (topRadius - bottomRadius) * height;
          if (distance - radius < wall && distance > 0.05) {
            collide(bx / distance, 0, z / distance, wall + radius - distance, ox, oy, radius);
            isTouching = true;
          }
        }
        for (const other of near) {
          const dz = z - other.z;
          for (const obstacle of other.balls) {
            const dx = x + ox - obstacle.x;
            const dy = y + oy - obstacle.y;
            const gap = radius + obstacle.radius;
            const squared = dx * dx + dy * dy + dz * dz;
            if (squared < gap * gap && squared > 1e-8) {
              const distance = Math.sqrt(squared);
              collide(dx / distance, dy / distance, dz / distance, gap - distance, ox, oy, radius);
              isTouching = true;
            }
          }
        }
      }
      if (isTouching) {
        spin *= 1 - 5 * secondsPerStep;
      }
    }

    const isAway = x < left || x > right || Math.abs(z) > maxDepth;
    if (isTouching && isAway) {
      return null;
    }
    const isStill = isTouching && Math.hypot(vx, vy, vz) < 0.2 && Math.abs(spin) < 0.9;
    stillFrames = isStill ? stillFrames + 1 : 0;
    if (stillFrames === 9) {
      return { piece, path, topAt };
    }
  }
  return null;
}

// Lying pieces do not give way. A column could stand on them that would tumble in a real heap.
function isColumn({ x, y, z }: LyingPiece, lying: readonly LyingPiece[]): boolean {
  if (y < 0.3) {
    return false;
  }
  let left = 0;
  let right = 0;
  for (const other of lying) {
    for (const ball of other.balls) {
      if (ball.y < y && Math.hypot(ball.x - x, ball.y - y, other.z - z) < 0.5) {
        left += ball.x < x - 0.08 ? 1 : 0;
        right += ball.x > x + 0.08 ? 1 : 0;
      }
    }
  }
  return Math.min(left, right) < 6;
}

// In every picture the light comes from the top left. Next to the others, a piece would look wrong
// with its shade on top.
function isLitFromAbove({ piece, path }: Flight): boolean {
  const { angle } = poseAt(path, durationOf(path));
  return Math.cos(angle - (piece.isMirrored ? 1.4 : 0)) > 0.1;
}

// Throws one piece so that it comes to lie next to the bucket. Null means that this attempt did not
// end well and that another one is needed. Calculating one takes a phone some milliseconds, so
// whoever calls this decides when to go on.
export function throwOut(
  lying: readonly LyingPiece[],
  landing: Landing,
  random: Random = Math.random,
): Flight | null {
  const up = between(random, 12.4, 17);
  const side = Math.sign(landing.target);
  const x = side * between(random, 0, 0.3);
  const seconds = 0.2 + 0.0105 * up;
  const flight = follow(
    anyPiece(random),
    {
      x,
      y: rim + 0.12,
      z: between(random, -0.1, 0.1),
      angle: between(random, 0, 2 * Math.PI),
      vx: (around(random, landing.target, landing.spread) - x) / seconds,
      vy: up,
      vz: (landing.depth * around(random, 0.08, 0.2)) / seconds,
      spin: -side * between(random, 3, 16),
    },
    lying,
    landing,
  );
  if (!flight || !isLitFromAbove(flight)) {
    return null;
  }
  const end = lie(flight);
  const isInBucket = Math.hypot(end.x, end.z) < bottomRadius + 0.05;
  return isInBucket || isColumn(end, lying) ? null : flight;
}

type Motion = { x: number; y: number; z: number; vx: number; vy: number; vz: number };

// Moves something on by one frame that touches nothing but air.
function moveThroughAir(motion: Motion) {
  for (let step = 0; step < stepsPerFrame; step++) {
    const speed = Math.hypot(motion.vx, motion.vy, motion.vz);
    const drag = (gravity / terminalSpeed ** 2) * speed * secondsPerStep;
    motion.vx -= drag * motion.vx;
    motion.vy -= drag * motion.vy + gravity * secondsPerStep;
    motion.vz -= drag * motion.vz;
    motion.x += motion.vx * secondsPerStep;
    motion.y += motion.vy * secondsPerStep;
    motion.z += motion.vz * secondsPerStep;
  }
}

// Throws a piece from anywhere above the floor so that it falls into the bucket from above. It rises
// at least as high as this above both of them.
export function throwInto(
  piece: Piece,
  from: Pose,
  rise: number,
  random: Random = Math.random,
): Flight {
  const target = { x: between(random, -0.3, 0.3), y: rim + 0.12, z: 0 };
  const height = Math.max(from.y, target.y) + rise * between(random, 0.8, 1.2) - from.y;
  const spin = (target.x > from.x ? -1 : 1) * between(random, 6, 11);
  let vx = 0;
  let vy = Math.sqrt(2 * gravity * height);
  let vz = 0;
  let flight: Flight = { piece, path: [], topAt: 0 };

  // With air in the way there is no simple formula, so the aim is corrected a few times.
  for (let round = 0; round < 14; round++) {
    const path = [from.x, from.y, from.z, from.angle];
    const motion = { x: from.x, y: from.y, z: from.z, vx, vy, vz };
    let top = from.y;
    let topAt = 0;
    let frame = 0;
    while (motion.vy > 0 || motion.y > target.y) {
      moveThroughAir(motion);
      frame++;
      if (motion.y > top) {
        top = motion.y;
        topAt = frame / framesPerSecond;
      }
      path.push(motion.x, motion.y, motion.z, from.angle + (spin * frame) / framesPerSecond);
    }
    flight = { piece, path, topAt };
    const seconds = frame / framesPerSecond;
    vx += (1.2 * (target.x - motion.x)) / seconds;
    vz += (1.2 * (target.z - motion.z)) / seconds;
    vy *= Math.sqrt(height / (top - from.y));
  }
  return flight;
}

// Lets a piece fall that has followed its path for so long, now that there is no floor any more. The
// new path ends that far below the floor.
export function fallDown(
  path: readonly number[],
  seconds: number,
  depth: number,
  random: Random = Math.random,
): number[] {
  const { x, y, z, angle } = poseAt(path, seconds);
  const before = poseAt(path, seconds - 1 / framesPerSecond);
  const motion = {
    x,
    y,
    z,
    // Pieces in a heap push each other a little.
    vx: (x - before.x) * framesPerSecond + between(random, -0.8, 0.8),
    vy: (y - before.y) * framesPerSecond,
    vz: 0,
  };
  const spin = between(random, -6, 6);
  const fall = [x, y, z, angle];
  for (let frame = 1; motion.y > -depth; frame++) {
    moveThroughAir(motion);
    fall.push(motion.x, motion.y, motion.z, angle + (spin * frame) / framesPerSecond);
  }
  return fall;
}
