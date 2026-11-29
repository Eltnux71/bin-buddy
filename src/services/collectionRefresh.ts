import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Collection } from "@/types/Collection";
import { getCollections } from "@/services/councilApi";
import { scheduleNextBinReminder } from "@/services/notifications";
import {
  getNextCollection,
  getUpcomingCollections,
  isCachedCollectionSchedule,
  type CachedCollectionSchedule,
} from "@/utils/collections";
import { updateNextCollectionWidget } from "@/widgets/updateNextCollectionWidget";
import {
  getActiveProperty,
  getCollectionCacheKey,
  getSavedProperties,
} from "@/services/properties";

const REFRESH_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
let collectionIntegrationsQueue: Promise<void> = Promise.resolve();
let collectionIntegrationsRequestId = 0;
const refreshesInProgress = new Map<string, Promise<Collection[]>>();

export async function getCachedCollections(
  propertyUprn?: string
): Promise<Collection[] | null> {
  const property = propertyUprn
    ? { uprn: propertyUprn }
    : await getActiveProperty();
  if (!property) return null;

  const cachedSchedule = await readCachedSchedule(property.uprn);

  return cachedSchedule
    ? getUpcomingCollections(cachedSchedule.collections)
    : null;
}

export async function refreshCollectionsIfDue(
  expectedPropertyUprn?: string
): Promise<Collection[]> {
  const property = await getActiveProperty();
  if (!property) {
    return expectedPropertyUprn
      ? []
      : updateCollectionIntegrations([]);
  }
  if (expectedPropertyUprn && property.uprn !== expectedPropertyUprn) {
    return [];
  }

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

  return refreshCollections(property.uprn);
}

export async function refreshCollections(
  expectedPropertyUprn?: string
): Promise<Collection[]> {
  const property = await getActiveProperty();
  if (!property) {
    return expectedPropertyUprn
      ? []
      : updateCollectionIntegrations([]);
  }
  if (expectedPropertyUprn && property.uprn !== expectedPropertyUprn) {
    return [];
  }

  const existingRefresh = refreshesInProgress.get(property.uprn);
  if (existingRefresh) return existingRefresh;

  const refresh = refreshPropertySchedule(property.uprn);
  refreshesInProgress.set(property.uprn, refresh);
  try {
    return await refresh;
  } finally {
    if (refreshesInProgress.get(property.uprn) === refresh) {
      refreshesInProgress.delete(property.uprn);
    }
  }
}

export async function clearCollectionIntegrations(): Promise<void> {
  await updateCollectionIntegrations([]);
}

async function refreshPropertySchedule(
  propertyUprn: string
): Promise<Collection[]> {
  const collections = await getCollections(propertyUprn);
  const upcomingCollections = getUpcomingCollections(collections);
  const savedProperties = await getSavedProperties();
  if (!savedProperties.some((property) => property.uprn === propertyUprn)) {
    return upcomingCollections;
  }

  const cacheKey = getCollectionCacheKey(propertyUprn);
  await AsyncStorage.setItem(
    cacheKey,
    JSON.stringify({
      collections,
      refreshedAt: Date.now(),
    } satisfies CachedCollectionSchedule)
  );

  const savedPropertiesAfterWrite = await getSavedProperties();
  if (
    !savedPropertiesAfterWrite.some(
      (property) => property.uprn === propertyUprn
    )
  ) {
    await AsyncStorage.removeItem(cacheKey);
    return upcomingCollections;
  }

  const activeProperty = await getActiveProperty();
  if (activeProperty?.uprn === propertyUprn) {
    return updateCollectionIntegrations(collections, propertyUprn);
  }

  return upcomingCollections;
}

function updateCollectionIntegrations(
  collections: Collection[],
  propertyUprn?: string
): Promise<Collection[]> {
  const upcomingCollections = getUpcomingCollections(collections);
  const requestId = ++collectionIntegrationsRequestId;
  const update = collectionIntegrationsQueue.then(async () => {
    if (requestId !== collectionIntegrationsRequestId) {
      return upcomingCollections;
    }

    if (propertyUprn) {
      const activeProperty = await getActiveProperty();
      if (
        activeProperty?.uprn !== propertyUprn ||
        requestId !== collectionIntegrationsRequestId
      ) {
        return upcomingCollections;
      }
    }

    await scheduleNextBinReminder(
      getNextCollection(upcomingCollections),
      propertyUprn
    );

    const activeProperty = propertyUprn
      ? await getActiveProperty()
      : null;
    if (
      requestId !== collectionIntegrationsRequestId ||
      (propertyUprn && activeProperty?.uprn !== propertyUprn)
    ) {
      await scheduleNextBinReminder(null);
      return upcomingCollections;
    }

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
