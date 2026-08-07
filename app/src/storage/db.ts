import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Baby, CaregiverPrefs, LogEvent, ReminderRule } from "../domain/types";

interface NestlingDB extends DBSchema {
  babies: { key: string; value: Baby };
  events: { key: string; value: LogEvent; indexes: { babyId: string } };
  rules: { key: string; value: ReminderRule };
  prefs: { key: "singleton"; value: CaregiverPrefs };
}

let dbPromise: Promise<IDBPDatabase<NestlingDB>> | undefined;

export function getDb(): Promise<IDBPDatabase<NestlingDB>> {
  if (!dbPromise) {
    dbPromise = openDB<NestlingDB>("nestling", 1, {
      upgrade(db) {
        db.createObjectStore("babies", { keyPath: "id" });
        const events = db.createObjectStore("events", { keyPath: "id" });
        events.createIndex("babyId", "babyId");
        db.createObjectStore("rules", { keyPath: "id" });
        db.createObjectStore("prefs");
      },
    });
  }
  return dbPromise;
}

export async function loadBabies(): Promise<Baby[]> {
  return (await getDb()).getAll("babies");
}

export async function saveBaby(baby: Baby): Promise<void> {
  await (await getDb()).put("babies", baby);
}

export async function loadEvents(babyId: string): Promise<LogEvent[]> {
  return (await getDb()).getAllFromIndex("events", "babyId", babyId);
}

export async function saveEvent(event: LogEvent): Promise<void> {
  await (await getDb()).put("events", event);
}

export async function loadRules(babyId: string): Promise<ReminderRule[]> {
  const all = await (await getDb()).getAll("rules");
  return all.filter((r) => r.babyId === babyId);
}

export async function saveRule(rule: ReminderRule): Promise<void> {
  await (await getDb()).put("rules", rule);
}

export async function loadPrefs(): Promise<CaregiverPrefs | undefined> {
  return (await getDb()).get("prefs", "singleton");
}

export async function savePrefs(prefs: CaregiverPrefs): Promise<void> {
  await (await getDb()).put("prefs", prefs, "singleton");
}
