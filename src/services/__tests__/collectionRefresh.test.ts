import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Collection } from "@/types/Collection";
import {
  getCollectionCacheKey,
  removeSavedProperty,
  saveAndSelectProperty,
} from "@/services/properties";
import { refreshCollections } from "@/services/collectionRefresh";
import { getCollections } from "@/services/councilApi";
import { scheduleNextBinReminder } from "@/services/notifications";
import { updateNextCollectionWidget } from "@/widgets/updateNextCollectionWidget";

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
});
