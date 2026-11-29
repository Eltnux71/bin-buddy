import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Collection } from "@/types/Collection";
import { getCollections } from "@/services/councilApi";
import { scheduleNextBinReminder } from "@/services/notifications";
import { getNextCollection, getUpcomingCollections } from "@/utils/collections";
import { updateNextCollectionWidget } from "@/widgets/updateNextCollectionWidget";
import {
  getActiveProperty,
  getCollectionCacheKey,
  getSavedProperties,
} from "@/services/properties";

const REFRESH_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
let collectionIntegrationsQueue: Promise<void> = Promise.resolve();

interface CachedCollectionSchedule {
  collections: Collection[];
  refreshedAt: number;
}

export async function getCachedCollections(): Promise<Collection[] | null> {
  const property = await getActiveProperty();
  if (!property) return null;

  const cachedSchedule = await readCachedSchedule(property.uprn);

  return cachedSchedule
    ? getUpcomingCollections(cachedSchedule.collections)
    : null;
}

export async function refreshCollectionsIfDue(): Promise<Collection[]> {
  const property = await getActiveProperty();
  if (!property) return updateCollectionIntegrations([]);

  const cachedSchedule = await readCachedSchedule(property.uprn);
  const now = Date.now();

  if (
    cachedSchedule &&
    now >= cachedSchedule.refreshedAt &&
    now - cachedSchedule.refreshedAt < REFRESH_INTERVAL_MS
  ) {
    return updateCollectionIntegrations(
      getUpcomingCollections(cachedSchedule.collections, new Date(now)),
      property.uprn
    );
  }

  return refreshCollections();
}

export async function refreshCollections(): Promise<Collection[]> {
  const property = await getActiveProperty();
  if (!property) return updateCollectionIntegrations([]);

  const collections = await getCollections(property.uprn);

  const cacheKey = getCollectionCacheKey(property.uprn);
  await AsyncStorage.setItem(
    cacheKey,
    JSON.stringify({
      collections,
      refreshedAt: Date.now(),
    } satisfies CachedCollectionSchedule)
  );

  const savedProperties = await getSavedProperties();
  if (
    !savedProperties.some(
      (savedProperty) => savedProperty.uprn === property.uprn
    )
  ) {
    await AsyncStorage.removeItem(cacheKey);
    return getUpcomingCollections(collections);
  }

  return updateCollectionIntegrations(collections, property.uprn);
}

export async function clearCollectionIntegrations(): Promise<void> {
  await updateCollectionIntegrations([]);
}

function updateCollectionIntegrations(
  collections: Collection[],
  propertyUprn?: string
): Promise<Collection[]> {
  const upcomingCollections = getUpcomingCollections(collections);
  const update = collectionIntegrationsQueue.then(async () => {
    if (propertyUprn) {
      const activeProperty = await getActiveProperty();
      if (activeProperty?.uprn !== propertyUprn) {
        return upcomingCollections;
      }
    }

    const nextCollection = getNextCollection(upcomingCollections);
    await scheduleNextBinReminder(nextCollection);
    try {
      await updateNextCollectionWidget(upcomingCollections);
    } catch (error) {
      console.error("Failed to update the Android widget:", error);
    }

    return upcomingCollections;
  });

  collectionIntegrationsQueue = update.then(
    () => undefined,
    () => undefined
  );
  return update;
}

async function readCachedSchedule(
  uprn: string
): Promise<CachedCollectionSchedule | null> {
  const rawValue = await AsyncStorage.getItem(getCollectionCacheKey(uprn));
  if (rawValue === null) return null;

  let cachedValue: unknown;
  try {
    cachedValue = JSON.parse(rawValue);
  } catch (error) {
    console.error("Discarding invalid cached collection data:", error);
    await AsyncStorage.removeItem(getCollectionCacheKey(uprn));
    return null;
  }

  if (!isCachedCollectionSchedule(cachedValue)) {
    console.error("Discarding invalid cached collection data.");
    await AsyncStorage.removeItem(getCollectionCacheKey(uprn));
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
