import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import type { Collection } from "@/types/Collection";
import { getBinReminderDate, getBinType } from "@/utils/collections";

Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowBanner: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowList: true,
    }),
});

const BIN_REMINDER_KIND = "bin-buddy-collection-reminder";

export async function requestNotificationPermissions() {
    if (Platform.OS === "web") {
        return false;
    }

    const { status: currentStatus } =
        await Notifications.getPermissionsAsync();

    if (currentStatus === "granted") {
        return true;
    }

    const { status } = await Notifications.requestPermissionsAsync();

    return status === "granted";
}

export async function scheduleNextBinReminder(
    collection: Collection | null
) {
    if (Platform.OS === "web") {
        return;
    }

    const { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") {
        return;
    }

    const scheduledNotifications =
        await Notifications.getAllScheduledNotificationsAsync();
    const existingReminders = scheduledNotifications.filter(isBinReminder);
    const reminderDate = collection
        ? getBinReminderDate(collection.start)
        : null;

    if (!collection || !reminderDate) {
        await cancelReminders(existingReminders);
        return;
    }

    const binType = getBinType(collection.title);

    const existingReminder = existingReminders.find((notification) => {
        const data = notification.content.data;

        return (
            data?.kind === BIN_REMINDER_KIND &&
            data.collectionId === collection.id &&
            data.collectionStart === collection.start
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

    const identifier = await Notifications.scheduleNotificationAsync({
        content: {
            title: `Tomorrow: ${binType} collection`,
            body: `Put your ${binType.toLowerCase()} bin out tonight.`,
            data: {
                kind: BIN_REMINDER_KIND,
                collectionId: collection.id,
                collectionStart: collection.start,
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

function isBinReminder(
    notification: Notifications.NotificationRequest
): boolean {
    return (
        notification.content.data?.kind === BIN_REMINDER_KIND ||
        notification.content.title?.startsWith("Tomorrow: ") === true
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
