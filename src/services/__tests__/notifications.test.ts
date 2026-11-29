import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { getCollectionRemindersEnabled } from "@/services/notifications";

jest.mock("expo-notifications", () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(),
  AndroidImportance: { DEFAULT: 3 },
  IosAuthorizationStatus: { PROVISIONAL: 3, EPHEMERAL: 4 },
}));

describe("collection reminder preference", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest
      .spyOn(Notifications, "getPermissionsAsync")
      .mockResolvedValue({ granted: false } as Notifications.NotificationPermissionsStatus);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("preserves enabled intent when the OS permission is revoked", async () => {
    await AsyncStorage.setItem("bin-buddy.collection-reminders-enabled", "true");

    await expect(getCollectionRemindersEnabled()).resolves.toBe(true);
    expect(
      await AsyncStorage.getItem("bin-buddy.collection-reminders-enabled")
    ).toBe("true");
  });

  it("does not infer an enabled preference from missing permission", async () => {
    await expect(getCollectionRemindersEnabled()).resolves.toBe(false);
    expect(
      await AsyncStorage.getItem("bin-buddy.collection-reminders-enabled")
    ).toBe("false");
  });
});
