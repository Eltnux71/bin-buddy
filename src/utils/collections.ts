import type { Collection } from "@/types/Collection";

export type BinType = "Recycling" | "Refuse";

export type CollectionReminderDay = "day-before" | "day-of";

export interface CachedCollectionSchedule {
  collections: Collection[];
  refreshedAt: number;
}

export interface CollectionReminderPreferences {
  day: CollectionReminderDay;
  time: string;
}

export const DEFAULT_COLLECTION_REMINDER_PREFERENCES: CollectionReminderPreferences =
  {
    day: "day-before",
    time: "19:00",
  };

export function isCollectionReminderDay(
  value: string
): value is CollectionReminderDay {
  return value === "day-before" || value === "day-of";
}

export function isValidCollectionReminderTime(value: string): boolean {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match !== null;
}

export function getBinType(title: string): BinType {
  return title.toLowerCase().includes("recycling") ? "Recycling" : "Refuse";
}

export function getCollectionDate(start: string): Date | null {
  const value = start.trim();
  if (!value) return null;

  const legacyDateMatch = /^\/Date\((-?\d+)(?:[+-]\d{4})?\)\/$/.exec(value);
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const isoDateTimeMatch =
    /^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)?$/i.exec(
      value
    );
  const dateParts = dateOnlyMatch ?? isoDateTimeMatch;

  if (dateParts) {
    const [, yearValue, monthValue, dayValue] = dateParts;
    const year = Number(yearValue);
    const month = Number(monthValue);
    const day = Number(dayValue);
    const calendarDate = new Date(0);
    calendarDate.setFullYear(year, month - 1, day);
    calendarDate.setHours(0, 0, 0, 0);
    if (
      calendarDate.getFullYear() !== year ||
      calendarDate.getMonth() !== month - 1 ||
      calendarDate.getDate() !== day
    ) {
      return null;
    }
  }

  let date: Date;
  if (dateOnlyMatch) {
    const [, year, month, day] = dateOnlyMatch;
    date = new Date(0);
    date.setFullYear(Number(year), Number(month) - 1, Number(day));
    date.setHours(0, 0, 0, 0);
  } else if (legacyDateMatch) {
    date = new Date(Number(legacyDateMatch[1]));
  } else if (isoDateTimeMatch) {
    date = new Date(value);
  } else if (/^-?\d{10,13}$/.test(value)) {
    date = new Date(Number(value));
  } else {
    return null;
  }

  return Number.isFinite(date.getTime()) ? date : null;
}

export function isCollection(value: unknown): value is Collection {
  if (typeof value !== "object" || value === null) return false;

  const collection = value as Record<string, unknown>;

  return (
    typeof collection.id === "number" &&
    Number.isSafeInteger(collection.id) &&
    typeof collection.title === "string" &&
    collection.title.trim().length > 0 &&
    collection.title.length <= 120 &&
    !/[\u0000-\u001f\u007f]/.test(collection.title) &&
    typeof collection.start === "string" &&
    getCollectionDate(collection.start) !== null
  );
}

export function isCachedCollectionSchedule(
  value: unknown
): value is CachedCollectionSchedule {
  if (typeof value !== "object" || value === null) return false;

  const schedule = value as Record<string, unknown>;

  return (
    typeof schedule.refreshedAt === "number" &&
    Number.isFinite(schedule.refreshedAt) &&
    Array.isArray(schedule.collections) &&
    schedule.collections.every(isCollection)
  );
}

export function formatLocalCalendarDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getBinReminderDate(
  collectionStart: string,
  preferences: CollectionReminderPreferences,
  now: Date = new Date()
): Date | null {
  const collectionDate = getCollectionDate(collectionStart);
  if (!collectionDate) return null;

  const [hours, minutes] = preferences.time.split(":").map(Number);
  const reminderDate = new Date(0);
  reminderDate.setFullYear(
    collectionDate.getFullYear(),
    collectionDate.getMonth(),
    collectionDate.getDate() - (preferences.day === "day-before" ? 1 : 0)
  );
  reminderDate.setHours(hours, minutes, 0, 0);

  return Number.isFinite(reminderDate.getTime()) && reminderDate > now
    ? reminderDate
    : null;
}

export function getNextCollection(
  collections: Collection[],
  now: Date = new Date()
): Collection | null {
  return getUpcomingCollections(collections, now)[0] ?? null;
}

export function getUpcomingCollections(
  collections: Collection[],
  now: Date = new Date()
): Collection[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  return collections
    .filter((collection) => {
      const collectionDate = getCollectionDate(collection.start);
      if (!collectionDate) return false;

      const collectionDay = new Date(collectionDate);
      collectionDay.setHours(0, 0, 0, 0);
      return collectionDay.getTime() >= today.getTime();
    })
    .sort((first, second) => {
      const firstDate = getCollectionDate(first.start);
      const secondDate = getCollectionDate(second.start);
      return (firstDate?.getTime() ?? 0) - (secondDate?.getTime() ?? 0);
    });
}
