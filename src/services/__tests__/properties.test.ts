import { beforeEach, describe, expect, it } from "@jest/globals";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  getSavedProperties,
  getCollectionCacheKey,
} from "@/services/properties";

const LEGACY_COLLECTION_CACHE_KEY = "bin-buddy.collection-schedule";

describe("saved property legacy migration", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it("migrates valid legacy data only when property storage is absent", async () => {
    const legacySchedule = JSON.stringify({
      refreshedAt: Date.now(),
      collections: [{ id: 1, title: "Refuse", start: "2099-01-01" }],
    });
    await AsyncStorage.setItem(LEGACY_COLLECTION_CACHE_KEY, legacySchedule);

    const properties = await getSavedProperties();

    expect(properties).toHaveLength(1);
    expect(await AsyncStorage.getItem(getCollectionCacheKey(properties[0].uprn)))
      .toBe(legacySchedule);
    expect(await AsyncStorage.getItem(LEGACY_COLLECTION_CACHE_KEY)).toBeNull();
  });

  it("does not migrate legacy data when saved-property storage is malformed", async () => {
    const legacySchedule = JSON.stringify({
      refreshedAt: Date.now(),
      collections: [{ id: 1, title: "Refuse", start: "2099-01-01" }],
    });
    await AsyncStorage.setItem("bin-buddy.saved-properties", "{broken");
    await AsyncStorage.setItem(LEGACY_COLLECTION_CACHE_KEY, legacySchedule);

    expect(await getSavedProperties()).toEqual([]);
    expect(await getSavedProperties()).toEqual([]);
    expect(await AsyncStorage.getItem("bin-buddy.saved-properties")).toBe("[]");
    expect(await AsyncStorage.getItem(LEGACY_COLLECTION_CACHE_KEY)).toBe(
      legacySchedule
    );
  });
});
