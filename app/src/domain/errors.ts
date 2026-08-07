export type LogServiceError =
  | { kind: "future-start"; startedAt: number; now: number }
  | { kind: "invalid-range"; startedAt: number; endedAt: number }
  | { kind: "timer-already-running"; eventKind: string; babyId: string; existingEventId: string };

export class LogServiceException extends Error {
  readonly error: LogServiceError;
  constructor(error: LogServiceError) {
    super(describeError(error));
    this.error = error;
    this.name = "LogServiceException";
  }
}

function describeError(error: LogServiceError): string {
  switch (error.kind) {
    case "future-start":
      return `startedAt (${error.startedAt}) may not be after now (${error.now})`;
    case "invalid-range":
      return `endedAt (${error.endedAt}) must be >= startedAt (${error.startedAt})`;
    case "timer-already-running":
      return `a ${error.eventKind} timer is already running for baby ${error.babyId} (event ${error.existingEventId})`;
  }
}
