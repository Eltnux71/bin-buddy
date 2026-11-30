import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import type { TaskManagerTaskBody } from "expo-task-manager";
import { refreshCollectionsIfDue } from "@/services/collectionRefresh";
import { registerWeeklyCollectionRefresh } from "@/services/collectionBackgroundTask";

jest.mock("expo-background-task", () => ({
  getStatusAsync: jest.fn(),
  registerTaskAsync: jest.fn(),
  BackgroundTaskStatus: { Restricted: 1, Available: 2 },
  BackgroundTaskResult: { Success: 1, Failed: 2 },
}));
jest.mock("expo-task-manager", () => ({
  defineTask: jest.fn(),
  isAvailableAsync: jest.fn(),
  isTaskRegisteredAsync: jest.fn(),
}));
jest.mock("@/services/collectionRefresh", () => ({
  refreshCollectionsIfDue: jest.fn(),
}));

const TASK_NAME = "weekly-collection-refresh";
const registeredTask = jest
  .mocked(TaskManager.defineTask)
  .mock.calls.find(([name]) => name === TASK_NAME)?.[1];

describe("weekly collection background task", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("registers the task only when the task manager and OS support it", async () => {
    jest.mocked(TaskManager.isAvailableAsync).mockResolvedValue(true);
    jest
      .mocked(BackgroundTask.getStatusAsync)
      .mockResolvedValue(BackgroundTask.BackgroundTaskStatus.Available);
    jest.mocked(TaskManager.isTaskRegisteredAsync).mockResolvedValue(false);

    await registerWeeklyCollectionRefresh();

    expect(BackgroundTask.registerTaskAsync).toHaveBeenCalledWith(TASK_NAME, {
      minimumInterval: 7 * 24 * 60,
    });
  });

  it("does not register duplicate or unavailable tasks", async () => {
    jest.mocked(TaskManager.isAvailableAsync).mockResolvedValue(true);
    jest
      .mocked(BackgroundTask.getStatusAsync)
      .mockResolvedValue(BackgroundTask.BackgroundTaskStatus.Available);
    jest.mocked(TaskManager.isTaskRegisteredAsync).mockResolvedValue(true);

    await registerWeeklyCollectionRefresh();
    expect(BackgroundTask.registerTaskAsync).not.toHaveBeenCalled();

    jest.mocked(TaskManager.isTaskRegisteredAsync).mockResolvedValue(false);
    jest
      .mocked(BackgroundTask.getStatusAsync)
      .mockResolvedValue(BackgroundTask.BackgroundTaskStatus.Restricted);
    await registerWeeklyCollectionRefresh();
    expect(BackgroundTask.registerTaskAsync).not.toHaveBeenCalled();
  });

  it("reports task success and failure through Expo's executor", async () => {
    if (!registeredTask) {
      throw new Error("The weekly collection task was not defined.");
    }
    const body: TaskManagerTaskBody = {
      data: undefined,
      error: null,
      executionInfo: { eventId: "test", taskName: TASK_NAME },
    };

    jest.mocked(refreshCollectionsIfDue).mockResolvedValue([]);
    await expect(registeredTask(body)).resolves.toBe(
      BackgroundTask.BackgroundTaskResult.Success
    );

    jest
      .mocked(refreshCollectionsIfDue)
      .mockRejectedValue(new Error("storage unavailable"));
    jest.spyOn(console, "error").mockImplementation(() => {});
    await expect(registeredTask(body)).resolves.toBe(
      BackgroundTask.BackgroundTaskResult.Failed
    );
  });
});
