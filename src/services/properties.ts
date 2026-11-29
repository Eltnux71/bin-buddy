import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Property } from "@/types/Property";
import { isCachedCollectionSchedule } from "@/utils/collections";
import {
  invalidatePropertyRefresh,
  withPropertyCacheLock,
} from "@/services/collectionRefreshState";

const PROPERTIES_STORAGE_KEY = "bin-buddy.saved-properties";
const ACTIVE_PROPERTY_STORAGE_KEY = "bin-buddy.active-property-uprn";
const LEGACY_COLLECTION_CACHE_KEY = "bin-buddy.collection-schedule";
const COLLECTION_CACHE_PREFIX = "bin-buddy.collection-schedule.";
const LEGACY_PROPERTY_UPRN = "100031038143";
let legacyMigrationPromise: Promise<Property[]> | null = null;

export function getCollectionCacheKey(uprn: string): string {
  return `${COLLECTION_CACHE_PREFIX}${uprn}`;
}

export async function getSavedProperties(): Promise<Property[]> {
  const rawProperties = await AsyncStorage.getItem(PROPERTIES_STORAGE_KEY);
  if (rawProperties === null) {
    return migrateLegacyProperty();
  }

  let parsedProperties: unknown;
  try {
    parsedProperties = JSON.parse(rawProperties);
  } catch (error) {
    console.error("Discarding invalid saved property data:", error);
    await AsyncStorage.setItem(PROPERTIES_STORAGE_KEY, "[]");
    return [];
  }

  if (!Array.isArray(parsedProperties)) {
    console.error("Discarding invalid saved property data.");
    await AsyncStorage.setItem(PROPERTIES_STORAGE_KEY, "[]");
    return [];
  }

  const properties = parsedProperties.filter(isProperty);
  if (properties.length !== parsedProperties.length) {
    console.error("Discarding invalid saved property entries.");
    await AsyncStorage.setItem(
      PROPERTIES_STORAGE_KEY,
      JSON.stringify(properties)
    );
  }

  return properties;
}

export async function getActiveProperty(): Promise<Property | null> {
  const properties = await getSavedProperties();
  if (properties.length === 0) return null;

  const activeUprn = await AsyncStorage.getItem(ACTIVE_PROPERTY_STORAGE_KEY);
  const activeProperty = properties.find(
    (property) => property.uprn === activeUprn
  );
  if (activeProperty) return activeProperty;

  if (activeUprn !== null) {
    console.error(
      "Active property was not found; selecting the first saved property."
    );
  }

  await AsyncStorage.setItem(ACTIVE_PROPERTY_STORAGE_KEY, properties[0].uprn);
  return properties[0];
}

export async function saveAndSelectProperty(property: Property): Promise<void> {
  if (!isProperty(property)) {
    throw new Error("Cannot save an invalid property.");
  }

  const properties = await getSavedProperties();
  const updatedProperties = [
    property,
    ...properties.filter(
      (savedProperty) => savedProperty.uprn !== property.uprn
    ),
  ];

  await AsyncStorage.setItem(
    PROPERTIES_STORAGE_KEY,
    JSON.stringify(updatedProperties)
  );
  await AsyncStorage.setItem(ACTIVE_PROPERTY_STORAGE_KEY, property.uprn);
}

export async function selectSavedProperty(uprn: string): Promise<void> {
  const properties = await getSavedProperties();
  if (!properties.some((property) => property.uprn === uprn)) {
    throw new Error("That property is not in the saved properties list.");
  }

  await AsyncStorage.setItem(ACTIVE_PROPERTY_STORAGE_KEY, uprn);
}

export async function removeSavedProperty(uprn: string): Promise<void> {
  invalidatePropertyRefresh(uprn);
  await withPropertyCacheLock(uprn, async () => {
    const properties = await getSavedProperties();
    const updatedProperties = properties.filter(
      (property) => property.uprn !== uprn
    );
    if (updatedProperties.length === properties.length) return;

    await AsyncStorage.removeItem(getCollectionCacheKey(uprn));
    const activeUprn = await AsyncStorage.getItem(ACTIVE_PROPERTY_STORAGE_KEY);
    await AsyncStorage.setItem(
      PROPERTIES_STORAGE_KEY,
      JSON.stringify(updatedProperties)
    );

    if (activeUprn === uprn) {
      if (updatedProperties.length > 0) {
        await AsyncStorage.setItem(
          ACTIVE_PROPERTY_STORAGE_KEY,
          updatedProperties[0].uprn
        );
      } else {
        await AsyncStorage.removeItem(ACTIVE_PROPERTY_STORAGE_KEY);
      }
    }
    invalidatePropertyRefresh(uprn);
  });
}

function isProperty(value: unknown): value is Property {
  if (typeof value !== "object" || value === null) return false;

  const property = value as Record<string, unknown>;
  return (
    typeof property.uprn === "string" &&
    /^\d+$/.test(property.uprn) &&
    typeof property.address === "string" &&
    property.address.trim().length > 0 &&
    typeof property.postcode === "string"
  );
}

function migrateLegacyProperty(): Promise<Property[]> {
  if (!legacyMigrationPromise) {
    legacyMigrationPromise = migrateLegacyPropertyOnce().finally(() => {
      legacyMigrationPromise = null;
    });
  }

  return legacyMigrationPromise;
}

async function migrateLegacyPropertyOnce(): Promise<Property[]> {
  const legacySchedule = await AsyncStorage.getItem(
    LEGACY_COLLECTION_CACHE_KEY
  );
  if (legacySchedule === null) return [];

  let parsedSchedule: unknown;
  try {
    parsedSchedule = JSON.parse(legacySchedule);
  } catch (error) {
    console.error("Discarding invalid legacy collection data:", error);
    await AsyncStorage.removeItem(LEGACY_COLLECTION_CACHE_KEY);
    await AsyncStorage.setItem(PROPERTIES_STORAGE_KEY, "[]");
    return [];
  }

  if (!isCachedCollectionSchedule(parsedSchedule)) {
    console.error("Discarding invalid legacy collection data.");
    await AsyncStorage.removeItem(LEGACY_COLLECTION_CACHE_KEY);
    await AsyncStorage.setItem(PROPERTIES_STORAGE_KEY, "[]");
    return [];
  }

  const property: Property = {
    uprn: LEGACY_PROPERTY_UPRN,
    address: "Previously configured property",
    postcode: "",
  };

  await AsyncStorage.setItem(
    getCollectionCacheKey(property.uprn),
    legacySchedule
  );
  await AsyncStorage.setItem(
    PROPERTIES_STORAGE_KEY,
    JSON.stringify([property])
  );
  await AsyncStorage.setItem(ACTIVE_PROPERTY_STORAGE_KEY, property.uprn);
  await AsyncStorage.removeItem(LEGACY_COLLECTION_CACHE_KEY);

  return [property];
}
