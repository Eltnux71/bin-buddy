import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import {
  getCollectionRemindersEnabled,
  scheduleNextBinReminder,
} from "@/services/notifications";

jest.mock("expo-notifications", () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  SchedulableTriggerInputTypes: { DATE: "date" },
  AndroidImportance: { DEFAULT: 3 },
  IosAuthorizationStatus: { PROVISIONAL: 3, EPHEMERAL: 4 },
}));

describe("collection reminder preference", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.useRealTimers();
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValue({ granted: false } as Notifications.NotificationPermissionsStatus);
    jest
      .mocked(Notifications.getAllScheduledNotificationsAsync)
      .mockResolvedValue([]);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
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

  it("does not schedule a reminder if its time passes during permission checks", async () => {
    await AsyncStorage.setItem("bin-buddy.collection-reminders-enabled", "true");
    await AsyncStorage.setItem("bin-buddy.collection-reminder-day", "day-of");
    await AsyncStorage.setItem("bin-buddy.collection-reminder-time", "19:00");
    jest.useFakeTimers().setSystemTime(new Date(2026, 2, 29, 18, 59, 59));
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockImplementation(async () => {
        jest.setSystemTime(new Date(2026, 2, 29, 19, 0, 1));
        return { granted: true } as Notifications.NotificationPermissionsStatus;
      });

    await scheduleNextBinReminder(
      { id: 1, title: "Refuse", start: "2026-03-29" },
      "12345"
    );

    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});
