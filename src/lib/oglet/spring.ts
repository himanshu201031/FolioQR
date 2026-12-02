// A damped spring stepped once per frame (semi-implicit Euler): x chases a target, v is its velocity.

export interface Spring {
  x: number;
  v: number;
  k: number; // stiffness
  c: number; // damping
}

export const spring = (k: number, c: number): Spring => ({ x: 0, v: 0, k, c });

export function step(s: Spring, target: number, dt: number) {
  s.v += (s.k * (target - s.x) - s.c * s.v) * dt;
  s.x += s.v * dt;
}

// [stiffness, damping] of every spring in the piece
export const SPRINGS = {
  // the crew's moods, shared by all five: worried (the typo), joyful (signed up), relieved (the typo fixed)
  worry: [140, 20],
  joy: [260, 30],
  relief: [90, 17],
  // each character's body: hop height, lean toward the gaze, head shake, squash and stretch, face turn
  hop: [230, 14],
  lean: [70, 13],
  shake: [300, 10],
  squash: [360, 17],
  turn: [80, 14],
} as const satisfies Record<string, readonly [number, number]>;
