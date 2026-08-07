// Framework-free domain types — no React import here. Mirrors PRD §7.2's LogEvent shape.

export type EventKind =
  | "breastfeed"
  | "bottle"
  | "diaper"
  | "sleep"
  | "pump";

export type Side = "left" | "right" | "both";

export type FeedContents = "breastMilk" | "formula" | "mixed" | "donor";

export type DiaperKind = "wet" | "dirty" | "both";

export type StoolColor =
  | "black"
  | "darkGreen"
  | "yellow"
  | "brown"
  | "green"
  | "red"
  | "white";

export type SleepLocation =
  | "crib"
  | "bassinet"
  | "contact"
  | "stroller"
  | "car";

export type EventSource = "manual" | "widget" | "voice" | "import";

export interface Baby {
  id: string;
  name: string;
  birthDate: string; // ISO date, no time — matches how a parent thinks about "day 1"
  sex?: "male" | "female" | "unspecified";
  photoDataUrl?: string;
  isArchived: boolean;
}

export interface LogEvent {
  id: string; // client-generated, idempotency key — never insert on duplicate, upsert
  babyId: string;
  kind: EventKind;
  startedAt: number; // epoch ms
  endedAt?: number; // undefined while a timer is running

  side?: Side;
  volumeMl?: number;
  feedContents?: FeedContents;
  diaperKind?: DiaperKind;
  stoolColor?: StoolColor;
  sleepLocation?: SleepLocation;
  note?: string;

  createdBy?: string;
  source: EventSource;
  createdAt: number;
  modifiedAt: number;
  deletedAt?: number; // tombstone — never hard-delete, matches native's CloudKit-safe pattern
}

export interface ReminderRule {
  id: string;
  babyId: string;
  kind: "feed";
  intervalSeconds: number;
  maxGapSeconds?: number;
  isEnabled: boolean;
}

export interface CaregiverPrefs {
  displayName?: string;
  nightHoursStart: number; // 0-23, local hour true-black theme engages
  nightHoursEnd: number;
  notificationsEnabled: boolean;
}

export const defaultCaregiverPrefs: CaregiverPrefs = {
  nightHoursStart: 20,
  nightHoursEnd: 7,
  notificationsEnabled: false,
};
