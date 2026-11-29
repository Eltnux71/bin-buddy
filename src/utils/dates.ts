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

  today.setHours(0, 0, 0, 0);
  collectionDate.setHours(0, 0, 0, 0);

  const diffTime = collectionDate.getTime() - today.getTime();

  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}
