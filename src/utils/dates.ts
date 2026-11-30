import { getCollectionDate } from "./collections";

export function formatDate(start: string): string {
  const collectionDate = getCollectionDate(start);
  if (!collectionDate) return "";

  return collectionDate.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function formatShortDate(start: string): string {
  const collectionDate = getCollectionDate(start);
  if (!collectionDate) return "";

  return collectionDate.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export function daysUntil(start: string): number {
  const collectionDate = getCollectionDate(start);
  if (!collectionDate) return 0;
  const today = new Date();

  const todayOrdinal = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  const collectionOrdinal = Date.UTC(
    collectionDate.getFullYear(),
    collectionDate.getMonth(),
    collectionDate.getDate()
  );

  return Math.round((collectionOrdinal - todayOrdinal) / 86_400_000);
}
