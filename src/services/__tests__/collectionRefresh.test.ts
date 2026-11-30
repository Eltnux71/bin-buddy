import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Collection } from "@/types/Collection";
import {
  getActiveProperty,
  getCollectionCacheKey,
  getSavedProperties,
  removeSavedProperty,
  selectSavedProperty,
  saveAndSelectProperty,
} from "@/services/properties";
import { refreshCollections } from "@/services/collectionRefresh";
import { getCollections } from "@/services/councilApi";
import { scheduleNextBinReminder } from "@/services/notifications";
import { updateNextCollectionWidget } from "@/widgets/updateNextCollectionWidget";
import { getPropertyRefreshGeneration } from "@/services/collectionRefreshState";

jest.mock("@/services/councilApi", () => ({
  getCollections: jest.fn(),
}));
jest.mock("@/services/notifications", () => ({
  scheduleNextBinReminder: jest.fn(),
}));
jest.mock("@/widgets/updateNextCollectionWidget", () => ({
  updateNextCollectionWidget: jest.fn(),
}));

const collection: Collection = {
  id: 1,
  title: "Refuse",
  start: "2099-01-01",
};
const originalSetItemImplementation = jest
  .mocked(AsyncStorage.setItem)
  .getMockImplementation();

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

async function flushMicrotasks() {
  for (let index = 0; index < 12; index += 1) {
    await Promise.resolve();
  }
}

describe("property-scoped collection refresh", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalSetItemImplementation) {
      jest
        .mocked(AsyncStorage.setItem)
        .mockImplementation(originalSetItemImplementation);
    }
  });

  it("does not integrate a response after the active property changes", async () => {
    const request = deferred<Collection[]>();
    jest.mocked(getCollections).mockReturnValue(request.promise);
    await saveAndSelectProperty({
      uprn: "111",
      address: "One Street",
      postcode: "AA1 1AA",
    });

    const refresh = refreshCollections("111");
    await flushMicrotasks();
    expect(getCollections).toHaveBeenCalledWith("111");

    await saveAndSelectProperty({
      uprn: "222",
      address: "Two Street",
      postcode: "BB2 2BB",
    });
    request.resolve([collection]);
    await refresh;

    expect(
      await AsyncStorage.getItem(getCollectionCacheKey("111"))
    ).not.toBeNull();
    expect(scheduleNextBinReminder).not.toHaveBeenCalled();
    expect(updateNextCollectionWidget).not.toHaveBeenCalled();
  });

  it("cancels an integration when the active property changes mid-schedule", async () => {
    const request = deferred<Collection[]>();
    const integration = deferred<void>();
    const integrationStarted = deferred<void>();
    jest.mocked(getCollections).mockReturnValue(request.promise);
    jest
      .mocked(scheduleNextBinReminder)
      .mockImplementation(async (scheduledCollection) => {
        if (scheduledCollection) {
          integrationStarted.resolve();
          await integration.promise;
        }
      });
    await saveAndSelectProperty({
      uprn: "111",
      address: "One Street",
      postcode: "AA1 1AA",
    });

    const refresh = refreshCollections("111");
    await flushMicrotasks();
    request.resolve([collection]);
    await integrationStarted.promise;

    await saveAndSelectProperty({
      uprn: "222",
      address: "Two Street",
      postcode: "BB2 2BB",
    });
    integration.resolve();
    await refresh;

    expect(scheduleNextBinReminder).toHaveBeenLastCalledWith(null);
    expect(updateNextCollectionWidget).not.toHaveBeenCalled();
  });

  it("reconciles the widget if the active property changes during widget update", async () => {
    const widgetUpdate = deferred<void>();
    const widgetUpdateStarted = deferred<void>();
    jest.mocked(getCollections).mockResolvedValue([collection]);
    jest
      .mocked(updateNextCollectionWidget)
      .mockImplementation(async (collections) => {
        if (collections.length > 0) {
          widgetUpdateStarted.resolve();
          await widgetUpdate.promise;
        }
      });
    await saveAndSelectProperty({
      uprn: "111",
      address: "One Street",
      postcode: "AA1 1AA",
    });

    const refresh = refreshCollections("111");
    await widgetUpdateStarted.promise;
    await saveAndSelectProperty({
      uprn: "222",
      address: "Two Street",
      postcode: "BB2 2BB",
    });
    widgetUpdate.resolve();
    await refresh;

    expect(scheduleNextBinReminder).toHaveBeenLastCalledWith(null);
    expect(updateNextCollectionWidget).toHaveBeenNthCalledWith(2, []);
  });

  it("shares one in-flight request between concurrent refreshes", async () => {
    const request = deferred<Collection[]>();
    jest.mocked(getCollections).mockReturnValue(request.promise);
    await saveAndSelectProperty({
      uprn: "111",
      address: "One Street",
      postcode: "AA1 1AA",
    });

    const firstRefresh = refreshCollections("111");
    const secondRefresh = refreshCollections("111");
    await flushMicrotasks();
    expect(getCollections).toHaveBeenCalledTimes(1);

    request.resolve([collection]);
    const [firstResult, secondResult] = await Promise.all([
      firstRefresh,
      secondRefresh,
    ]);

    expect(firstResult).toEqual(secondResult);
    expect(scheduleNextBinReminder).toHaveBeenCalledTimes(1);
    expect(updateNextCollectionWidget).toHaveBeenCalledTimes(1);
  });

  it("does not cache a response after its property is removed", async () => {
    const request = deferred<Collection[]>();
    jest.mocked(getCollections).mockReturnValue(request.promise);
    await saveAndSelectProperty({
      uprn: "111",
      address: "One Street",
      postcode: "AA1 1AA",
    });

    const refresh = refreshCollections("111");
    await flushMicrotasks();
    await removeSavedProperty("111");
    request.resolve([collection]);
    await refresh;

    expect(await AsyncStorage.getItem(getCollectionCacheKey("111"))).toBeNull();
    expect(scheduleNextBinReminder).not.toHaveBeenCalled();
    expect(updateNextCollectionWidget).not.toHaveBeenCalled();
  });

  it("serializes concurrent removal of the same saved property", async () => {
    await saveAndSelectProperty({
      uprn: "111",
      address: "One Street",
      postcode: "AA1 1AA",
    });
    await saveAndSelectProperty({
      uprn: "222",
      address: "Two Street",
      postcode: "BB2 2BB",
    });
    await selectSavedProperty("111");

    await Promise.all([
      removeSavedProperty("111"),
      removeSavedProperty("111"),
    ]);

    expect(await getSavedProperties()).toEqual([
      { uprn: "222", address: "Two Street", postcode: "BB2 2BB" },
    ]);
    expect((await getActiveProperty())?.uprn).toBe("222");
    expect(await AsyncStorage.getItem(getCollectionCacheKey("111"))).toBeNull();
  });

  it("releases the cache lock and allows retry after a cache write failure", async () => {
    const cacheKey = getCollectionCacheKey("111");
    const originalSetItem = jest
      .mocked(AsyncStorage.setItem)
      .getMockImplementation();
    if (!originalSetItem) throw new Error("AsyncStorage setItem mock missing.");
    jest.mocked(getCollections).mockResolvedValue([collection]);
    await saveAndSelectProperty({
      uprn: "111",
      address: "One Street",
      postcode: "AA1 1AA",
    });

    jest.mocked(AsyncStorage.setItem).mockImplementation(async (key, value) => {
      if (key === cacheKey) throw new Error("Storage unavailable.");
      return originalSetItem(key, value);
    });

    await expect(refreshCollections("111")).rejects.toThrow(
      "Storage unavailable."
    );
    expect(scheduleNextBinReminder).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(cacheKey)).toBeNull();

    jest.mocked(AsyncStorage.setItem).mockImplementation(originalSetItem);
    await expect(refreshCollections("111")).resolves.toEqual([collection]);
    expect(await AsyncStorage.getItem(cacheKey)).not.toBeNull();
  });

  it("removes a cache write that was in flight when its property is removed", async () => {
    const request = deferred<Collection[]>();
    const cacheWrite = deferred<void>();
    const cacheWriteStarted = deferred<void>();
    const cacheKey = getCollectionCacheKey("111");
    const originalSetItem = jest
      .mocked(AsyncStorage.setItem)
      .getMockImplementation();
    if (!originalSetItem) throw new Error("AsyncStorage setItem mock missing.");
    jest.mocked(getCollections).mockReturnValue(request.promise);
    await saveAndSelectProperty({
      uprn: "111",
      address: "One Street",
      postcode: "AA1 1AA",
    });

    jest.mocked(AsyncStorage.setItem).mockImplementation(async (key, value) => {
      if (key === cacheKey) {
        cacheWriteStarted.resolve();
        await cacheWrite.promise;
      }
      return originalSetItem(key, value);
    });

    const refresh = refreshCollections("111");
    await flushMicrotasks();
    request.resolve([collection]);
    await cacheWriteStarted.promise;

    const startingGeneration = getPropertyRefreshGeneration("111");
    const removal = removeSavedProperty("111");
    expect(getPropertyRefreshGeneration("111")).toBe(startingGeneration + 1);
    cacheWrite.resolve();

    await Promise.all([refresh, removal]);

    expect(await AsyncStorage.getItem(cacheKey)).toBeNull();
    expect(scheduleNextBinReminder).not.toHaveBeenCalled();
    expect(updateNextCollectionWidget).not.toHaveBeenCalled();
  });
});
