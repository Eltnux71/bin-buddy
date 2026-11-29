import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Collection } from "@/types/Collection";
import { getCollections } from "@/services/councilApi";
import { scheduleNextBinReminder } from "@/services/notifications";
import { getNextCollection, getUpcomingCollections } from "@/utils/collections";
import { updateNextCollectionWidget } from "@/widgets/updateNextCollectionWidget";

const COLLECTION_CACHE_KEY = "bin-buddy.collection-schedule";
const REFRESH_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

interface CachedCollectionSchedule {
  collections: Collection[];
  refreshedAt: number;
}

export async function getCachedCollections(): Promise<Collection[] | null> {
  const cachedSchedule = await readCachedSchedule();

  return cachedSchedule
    ? getUpcomingCollections(cachedSchedule.collections)
    : null;
}

export async function refreshCollectionsIfDue(): Promise<Collection[]> {
  const cachedSchedule = await readCachedSchedule();
  const now = Date.now();

  if (
    cachedSchedule &&
    now >= cachedSchedule.refreshedAt &&
    now - cachedSchedule.refreshedAt < REFRESH_INTERVAL_MS
  ) {
    const upcomingCollections = getUpcomingCollections(
      cachedSchedule.collections,
      new Date(now)
    );
    await scheduleNextBinReminder(upcomingCollections[0] ?? null);
    try {
      await updateNextCollectionWidget(upcomingCollections);
    } catch (error) {
      console.error("Failed to update the Android widget:", error);
    }
    return upcomingCollections;
  }

  const collections = await getCollections();

  await AsyncStorage.setItem(
    COLLECTION_CACHE_KEY,
    JSON.stringify({
      collections,
      refreshedAt: Date.now(),
    } satisfies CachedCollectionSchedule)
  );
  await scheduleNextBinReminder(getNextCollection(collections));
  try {
    await updateNextCollectionWidget(getUpcomingCollections(collections));
  } catch (error) {
    console.error("Failed to update the Android widget:", error);
  }

  return collections;
}

async function readCachedSchedule(): Promise<CachedCollectionSchedule | null> {
  const rawValue = await AsyncStorage.getItem(COLLECTION_CACHE_KEY);
  if (rawValue === null) return null;

  let cachedValue: unknown;
  try {
    cachedValue = JSON.parse(rawValue);
  } catch (error) {
    console.error("Discarding invalid cached collection data:", error);
    await AsyncStorage.removeItem(COLLECTION_CACHE_KEY);
    return null;
  }

  if (!isCachedCollectionSchedule(cachedValue)) {
    console.error("Discarding invalid cached collection data.");
    await AsyncStorage.removeItem(COLLECTION_CACHE_KEY);
    return null;
  }

  return cachedValue;
}

function isCachedCollectionSchedule(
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

function isCollection(value: unknown): value is Collection {
  if (typeof value !== "object" || value === null) return false;

  const collection = value as Record<string, unknown>;

  return (
    typeof collection.id === "number" &&
    typeof collection.title === "string" &&
    typeof collection.start === "string"
  );
}
