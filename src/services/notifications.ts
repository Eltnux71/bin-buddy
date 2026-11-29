import * as Notifications from "expo-notifications";
import {
  AndroidImportance,
  IosAuthorizationStatus,
  type NotificationPermissionsStatus,
} from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import type { Collection } from "@/types/Collection";
import {
  DEFAULT_COLLECTION_REMINDER_PREFERENCES,
  getBinReminderDate,
  getBinType,
  isCollectionReminderDay,
  isValidCollectionReminderTime,
  type CollectionReminderPreferences,
} from "@/utils/collections";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowList: true,
  }),
});

const BIN_REMINDER_KIND = "bin-buddy-collection-reminder";
const BIN_REMINDER_CHANNEL_ID = "collection-reminders";
const COLLECTION_REMINDERS_ENABLED_KEY =
  "bin-buddy.collection-reminders-enabled";
const COLLECTION_REMINDER_DAY_KEY = "bin-buddy.collection-reminder-day";
const COLLECTION_REMINDER_TIME_KEY = "bin-buddy.collection-reminder-time";

export type CollectionNotificationPermissionStatus =
  | "granted"
  | "denied"
  | "unavailable";

export async function getCollectionReminderPreferences(): Promise<CollectionReminderPreferences> {
  const [storedDay, storedTime] = await Promise.all([
    AsyncStorage.getItem(COLLECTION_REMINDER_DAY_KEY),
    AsyncStorage.getItem(COLLECTION_REMINDER_TIME_KEY),
  ]);
  const day =
    storedDay && isCollectionReminderDay(storedDay)
      ? storedDay
      : DEFAULT_COLLECTION_REMINDER_PREFERENCES.day;
  const time =
    storedTime && isValidCollectionReminderTime(storedTime)
      ? storedTime
      : DEFAULT_COLLECTION_REMINDER_PREFERENCES.time;

  if (storedDay !== null && !isCollectionReminderDay(storedDay)) {
    console.error("Resetting invalid collection reminder day preference.");
    await AsyncStorage.setItem(COLLECTION_REMINDER_DAY_KEY, day);
  }
  if (storedTime !== null && !isValidCollectionReminderTime(storedTime)) {
    console.error("Resetting invalid collection reminder time preference.");
    await AsyncStorage.setItem(COLLECTION_REMINDER_TIME_KEY, time);
  }

  return { day, time };
}

export async function setCollectionReminderPreferences(
  preferences: CollectionReminderPreferences
): Promise<void> {
  if (!isCollectionReminderDay(preferences.day)) {
    throw new Error("Invalid collection reminder day.");
  }
  if (!isValidCollectionReminderTime(preferences.time)) {
    throw new Error("Invalid collection reminder time.");
  }

  await AsyncStorage.multiSet([
    [COLLECTION_REMINDER_DAY_KEY, preferences.day],
    [COLLECTION_REMINDER_TIME_KEY, preferences.time],
  ]);
}

export async function getCollectionRemindersEnabled(): Promise<boolean> {
  if (Platform.OS === "web") {
    return false;
  }

  const storedValue = await AsyncStorage.getItem(
    COLLECTION_REMINDERS_ENABLED_KEY
  );
  if (storedValue === "false") {
    return false;
  }
  if (storedValue === "true") {
    return true;
  }
  if (storedValue !== null) {
    console.error("Resetting invalid collection reminder preference.");
  }

  const permissions = await Notifications.getPermissionsAsync();
  const enabled = hasNotificationPermission(permissions);
  await AsyncStorage.setItem(COLLECTION_REMINDERS_ENABLED_KEY, String(enabled));
  return enabled;
}

export async function getCollectionNotificationPermissionStatus(): Promise<CollectionNotificationPermissionStatus> {
  if (Platform.OS === "web") {
    return "unavailable";
  }

  const permissions = await Notifications.getPermissionsAsync();
  return hasNotificationPermission(permissions) ? "granted" : "denied";
}

export async function setCollectionRemindersEnabled(
  enabled: boolean
): Promise<void> {
  if (Platform.OS === "web" && enabled) {
    throw new Error("Collection reminders are not available on web.");
  }

  await AsyncStorage.setItem(COLLECTION_REMINDERS_ENABLED_KEY, String(enabled));
}

export async function requestNotificationPermissions() {
  if (Platform.OS === "web") {
    return false;
  }

  await ensureCollectionReminderChannel();
  const currentPermissions = await Notifications.getPermissionsAsync();

  if (hasNotificationPermission(currentPermissions)) {
    return true;
  }

  const requestedPermissions = await Notifications.requestPermissionsAsync();

  return hasNotificationPermission(requestedPermissions);
}

export async function scheduleNextBinReminder(
  collection: Collection | null,
  propertyUprn?: string
) {
  if (Platform.OS === "web") {
    return;
  }
  if (collection && (!propertyUprn || !/^\d+$/.test(propertyUprn))) {
    throw new Error("A valid property is required to schedule a reminder.");
  }

  const isEnabled = await getCollectionRemindersEnabled();
  const scheduledNotifications =
    await Notifications.getAllScheduledNotificationsAsync();
  const existingReminders = scheduledNotifications.filter(isBinReminder);
  const preferences =
    isEnabled && collection ? await getCollectionReminderPreferences() : null;
  const reminderDate =
    collection && preferences
      ? getBinReminderDate(collection.start, preferences)
      : null;

  if (!isEnabled || !collection || !preferences || !reminderDate) {
    await cancelReminders(existingReminders);
    return;
  }

  const permissions = await Notifications.getPermissionsAsync();
  if (!hasNotificationPermission(permissions)) {
    await cancelReminders(existingReminders);
    return;
  }

  await ensureCollectionReminderChannel();
  const binType = getBinType(collection.title);

  const existingReminder = existingReminders.find((notification) => {
    const data = notification.content.data;

    return (
      data?.kind === BIN_REMINDER_KIND &&
      data.propertyUprn === propertyUprn &&
      data.collectionId === collection.id &&
      data.collectionStart === collection.start &&
      data.reminderDay === preferences.day &&
      data.reminderTime === preferences.time
    );
  });

  if (existingReminder) {
    await cancelReminders(
      existingReminders.filter(
        (notification) =>
          notification.identifier !== existingReminder.identifier
      )
    );
    return;
  }

  if (
    !Number.isFinite(reminderDate.getTime()) ||
    reminderDate.getTime() <= Date.now()
  ) {
    await cancelReminders(existingReminders);
    return;
  }

  const identifier = await Notifications.scheduleNotificationAsync({
    content: {
      title: `${preferences.day === "day-before" ? "Tomorrow" : "Today"}: ${binType} collection`,
      body:
        preferences.day === "day-before"
          ? `Put your ${binType.toLowerCase()} bin out tonight.`
          : `Your ${binType.toLowerCase()} collection is today.`,
      ...(Platform.OS === "android"
        ? { channelId: BIN_REMINDER_CHANNEL_ID }
        : {}),
      data: {
        kind: BIN_REMINDER_KIND,
        propertyUprn,
        collectionId: collection.id,
        collectionStart: collection.start,
        reminderDay: preferences.day,
        reminderTime: preferences.time,
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: reminderDate,
    },
  });

  await cancelReminders(
    existingReminders.filter(
      (notification) => notification.identifier !== identifier
    )
  );
}

function hasNotificationPermission(
  permissions: NotificationPermissionsStatus
): boolean {
  return (
    permissions.granted ||
    permissions.ios?.status === IosAuthorizationStatus.PROVISIONAL ||
    permissions.ios?.status === IosAuthorizationStatus.EPHEMERAL
  );
}

async function ensureCollectionReminderChannel(): Promise<void> {
  if (Platform.OS !== "android") return;

  await Notifications.setNotificationChannelAsync(BIN_REMINDER_CHANNEL_ID, {
    name: "Collection reminders",
    importance: AndroidImportance.DEFAULT,
  });
}

function isBinReminder(
  notification: Notifications.NotificationRequest
): boolean {
  return (
    notification.content.data?.kind === BIN_REMINDER_KIND ||
    notification.content.title?.startsWith("Tomorrow: ") === true ||
    notification.content.title?.startsWith("Today: ") === true
  );
}

async function cancelReminders(
  notifications: Notifications.NotificationRequest[]
) {
  for (const notification of notifications) {
    await Notifications.cancelScheduledNotificationAsync(
      notification.identifier
    );
  }
}
