import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";
import { refreshCollectionsIfDue } from "@/services/collectionRefresh";

const COLLECTION_REFRESH_TASK = "weekly-collection-refresh";
const WEEKLY_INTERVAL_MINUTES = 7 * 24 * 60;

if (Platform.OS !== "web") {
  TaskManager.defineTask(COLLECTION_REFRESH_TASK, async () => {
    try {
      await refreshCollectionsIfDue();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch (error) {
      console.error("Failed to refresh collections in the background:", error);
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export async function registerWeeklyCollectionRefresh(): Promise<void> {
  if (Platform.OS === "web") return;

  const isTaskManagerAvailable = await TaskManager.isAvailableAsync();
  if (!isTaskManagerAvailable) {
    console.warn("Background collection refresh is unavailable on this device.");
    return;
  }

  const status = await BackgroundTask.getStatusAsync();
  if (status !== BackgroundTask.BackgroundTaskStatus.Available) {
    console.warn("Background collection refresh is unavailable on this device.");
    return;
  }

  const isRegistered =
    await TaskManager.isTaskRegisteredAsync(COLLECTION_REFRESH_TASK);
  if (isRegistered) return;

  await BackgroundTask.registerTaskAsync(COLLECTION_REFRESH_TASK, {
    minimumInterval: WEEKLY_INTERVAL_MINUTES,
  });
}
