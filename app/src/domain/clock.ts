// No Date.now() / new Date() anywhere else in domain code — inject a clock so every
// time-dependent behaviour is a pure function of `now` and is exhaustively testable.

export interface Clock {
  now(): number; // epoch ms
}

export const systemClock: Clock = {
  now: () => Date.now(),
};

export function fixedClock(at: number): Clock {
  return { now: () => at };
}
