import type { Collection } from "@/types/Collection";

export type BinType = "Recycling" | "Refuse";

export function getBinType(title: string): BinType {
  return title.includes("Recycling") ? "Recycling" : "Refuse";
}

export function getCollectionDate(start: string): Date | null {
  const match = start.match(/\d+/);
  const date =
    /^\d+$/.test(start)
      ? new Date(Number(start))
      : start.includes("/Date(") && match
        ? new Date(Number(match[0]))
        : new Date(start);

  return Number.isNaN(date.getTime()) ? null : date;
}

export function getBinReminderDate(
  collectionStart: string,
  now: Date = new Date()
): Date | null {
  const collectionDate = getCollectionDate(collectionStart);
  if (!collectionDate) return null;

  const reminderDate = new Date(collectionDate);
  reminderDate.setDate(reminderDate.getDate() - 1);
  reminderDate.setHours(19, 0, 0, 0);

  return reminderDate > now ? reminderDate : null;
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
