import { useEffect, useState } from "react";
import {
  AppState,
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DateTimePicker } from "@expo/ui/community/datetime-picker";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { BottomTabInset, MaxContentWidth, Spacing } from "@/constants/theme";
import {
  getCollectionReminderPreferences,
  getCollectionNotificationPermissionStatus,
  getCollectionRemindersEnabled,
  requestNotificationPermissions,
  scheduleNextBinReminder,
  setCollectionReminderPreferences,
  setCollectionRemindersEnabled,
  type CollectionNotificationPermissionStatus,
} from "@/services/notifications";
import { refreshCollectionsIfDue } from "@/services/collectionRefresh";
import { useTheme } from "@/hooks/use-theme";
import {
  DEFAULT_COLLECTION_REMINDER_PREFERENCES,
  type CollectionReminderDay,
  type CollectionReminderPreferences,
} from "@/utils/collections";

export default function SettingsScreen() {
  const safeAreaInsets = useSafeAreaInsets();
  const theme = useTheme();
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [reminderPreferences, setReminderPreferences] =
    useState<CollectionReminderPreferences>(
      DEFAULT_COLLECTION_REMINDER_PREFERENCES
    );
  const [savedReminderPreferences, setSavedReminderPreferences] =
    useState<CollectionReminderPreferences>(
      DEFAULT_COLLECTION_REMINDER_PREFERENCES
    );
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTimePickerVisible, setIsTimePickerVisible] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [permissionStatus, setPermissionStatus] =
    useState<CollectionNotificationPermissionStatus>("unavailable");

  const contentPlatformStyle = Platform.select({
    android: {
      paddingTop: safeAreaInsets.top,
      paddingLeft: safeAreaInsets.left,
      paddingRight: safeAreaInsets.right,
      paddingBottom: safeAreaInsets.bottom + BottomTabInset + Spacing.four,
    },
    ios: {
      paddingTop: safeAreaInsets.top,
      paddingBottom: safeAreaInsets.bottom + BottomTabInset + Spacing.four,
    },
    web: {
      paddingTop: Spacing.six,
      paddingBottom: Spacing.four,
    },
  });

  useEffect(() => {
    let isMounted = true;

    void Promise.all([
      getCollectionRemindersEnabled(),
      getCollectionReminderPreferences(),
      getCollectionNotificationPermissionStatus(),
    ])
      .then(([enabled, preferences, notificationPermissionStatus]) => {
        if (isMounted) {
          setRemindersEnabled(enabled);
          setReminderPreferences(preferences);
          setSavedReminderPreferences(preferences);
          setPermissionStatus(notificationPermissionStatus);
        }
      })
      .catch((error: unknown) => {
        console.error("Failed to load collection reminder settings:", error);
        if (isMounted) {
          setErrorMessage("Couldn't load notification settings. Please retry.");
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextAppState) => {
      if (nextAppState !== "active" || Platform.OS === "web") return;

      void (async () => {
        try {
          const currentPermissionStatus =
            await getCollectionNotificationPermissionStatus();
          setPermissionStatus(currentPermissionStatus);

          if (remindersEnabled && currentPermissionStatus === "granted") {
            await refreshCollectionsIfDue();
          } else if (remindersEnabled) {
            await scheduleNextBinReminder(null);
          }
        } catch (error) {
          console.error(
            "Failed to reconcile collection reminder availability:",
            error
          );
          setErrorMessage(
            "Couldn't check or update reminder availability. Please retry."
          );
        }
      })();
    });

    return () => subscription.remove();
  }, [remindersEnabled]);

  const handleReminderChange = async (enabled: boolean) => {
    if (isLoading || isSaving) return;

    setIsSaving(true);
    setStatusMessage(null);
    setErrorMessage(null);
    let preferenceSaved = false;
    try {
      await setCollectionRemindersEnabled(enabled);
      preferenceSaved = true;
      setRemindersEnabled(enabled);

      if (enabled) {
        const permissionGranted = await requestNotificationPermissions();
        setPermissionStatus(permissionGranted ? "granted" : "denied");
        if (!permissionGranted) {
          setErrorMessage(
            "Your reminder preference is on, but notifications are blocked. Allow them in your device settings."
          );
          return;
        }

        try {
          const collections = await refreshCollectionsIfDue();
          setStatusMessage(
            collections.length > 0
              ? "Collection reminders are on."
              : "Reminders are on, but no upcoming collections are available."
          );
        } catch (error) {
          console.error("Failed to refresh after enabling reminders:", error);
          setErrorMessage(
            "Reminders are on, but the schedule couldn't be updated. Try refreshing Home."
          );
        }
      } else {
        try {
          await scheduleNextBinReminder(null);
          setStatusMessage("Collection reminders are off.");
        } catch (error) {
          console.error("Failed to cancel scheduled reminders:", error);
          setErrorMessage(
            "Reminders are off, but an existing scheduled reminder couldn't be cancelled."
          );
        }
      }
    } catch (error) {
      console.error("Failed to update collection reminder settings:", error);
      setErrorMessage(
        enabled && preferenceSaved
          ? "Your reminder preference is on, but notification permission or scheduling couldn't be completed."
          : enabled
            ? "Couldn't save your reminder preference. Please try again."
            : "Couldn't save the notification setting. Please try again."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveReminderPreferences = async () => {
    if (isLoading || isSaving) return;

    setIsTimePickerVisible(false);
    setIsSaving(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await setCollectionReminderPreferences(reminderPreferences);
      setSavedReminderPreferences(reminderPreferences);

      try {
        if (remindersEnabled) {
          const currentPermissionStatus =
            await getCollectionNotificationPermissionStatus();
          setPermissionStatus(currentPermissionStatus);
          if (currentPermissionStatus === "granted") {
            await refreshCollectionsIfDue();
          } else {
            await scheduleNextBinReminder(null);
            setErrorMessage(
              "Reminder timing was saved, but notifications are blocked in device settings."
            );
            return;
          }
        } else {
          await scheduleNextBinReminder(null);
        }
        setStatusMessage("Reminder timing saved.");
      } catch (error) {
        console.error("Failed to update the scheduled reminder:", error);
        setErrorMessage(
          "Reminder timing was saved, but the scheduled notification couldn't be updated."
        );
      }
    } catch (error) {
      console.error("Failed to save reminder timing:", error);
      setErrorMessage("Couldn't save reminder timing. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const accentColor = theme.text === "#ffffff" ? "#81C784" : "#2E7D32";
  const messageColor = errorMessage
    ? theme.text === "#ffffff"
      ? "#FFB4AB"
      : "#B3261E"
    : accentColor;
  const hasReminderPreferenceChanges =
    reminderPreferences.day !== savedReminderPreferences.day ||
    reminderPreferences.time !== savedReminderPreferences.time;

  return (
    <ThemedView style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, contentPlatformStyle]}
      >
        <View style={styles.container}>
          <ThemedText type="title" style={styles.title}>
            Settings
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.intro}>
            Choose whether Bin Buddy can remind you about upcoming collections.
          </ThemedText>

          <ThemedView type="backgroundElement" style={styles.settingCard}>
            <View style={styles.settingCopy}>
              <ThemedText type="smallBold">Collection reminders</ThemedText>
              <ThemedText
                type="small"
                themeColor="textSecondary"
                style={styles.description}
              >
                Get a notification about your next collection.
              </ThemedText>
            </View>
            {isLoading ? (
              <ActivityIndicator color={accentColor} />
            ) : (
              <Switch
                accessibilityLabel="Collection reminders"
                disabled={isSaving || Platform.OS === "web"}
                ios_backgroundColor={theme.backgroundSelected}
                onValueChange={(enabled) => void handleReminderChange(enabled)}
                thumbColor={theme.text}
                trackColor={{
                  false: theme.backgroundSelected,
                  true: accentColor,
                }}
                value={remindersEnabled}
              />
            )}
          </ThemedView>
          {remindersEnabled && permissionStatus === "denied" && (
            <ThemedText
              type="small"
              themeColor="textSecondary"
              style={styles.message}
            >
              Your reminder preference is on, but notifications are blocked in
              device settings.
            </ThemedText>
          )}

          <ThemedView type="backgroundElement" style={styles.preferencesCard}>
            <ThemedText type="smallBold">Reminder timing</ThemedText>
            <ThemedText
              type="small"
              themeColor="textSecondary"
              style={styles.description}
            >
              Choose which day and what time to be notified.
            </ThemedText>

            <View style={styles.dayOptions}>
              <ReminderDayOption
                day="day-before"
                disabled={isSaving || Platform.OS === "web"}
                onPress={() => {
                  setReminderPreferences((current) => ({
                    ...current,
                    day: "day-before",
                  }));
                  setStatusMessage(null);
                  setErrorMessage(null);
                }}
                selected={reminderPreferences.day === "day-before"}
                theme={theme}
                title="Day before"
              />
              <ReminderDayOption
                day="day-of"
                disabled={isSaving || Platform.OS === "web"}
                onPress={() => {
                  setReminderPreferences((current) => ({
                    ...current,
                    day: "day-of",
                  }));
                  setStatusMessage(null);
                  setErrorMessage(null);
                }}
                selected={reminderPreferences.day === "day-of"}
                theme={theme}
                title="Day of"
              />
            </View>

            <View style={styles.timeRow}>
              <ThemedText type="smallBold">Time</ThemedText>
              <Pressable
                accessibilityLabel={`Reminder time ${formatReminderTime(reminderPreferences.time)}`}
                accessibilityRole="button"
                disabled={isSaving || Platform.OS === "web"}
                onPress={() =>
                  setIsTimePickerVisible((visible) => !visible)
                }
                style={({ pressed }) => [
                  styles.timeButton,
                  {
                    borderColor: accentColor,
                    opacity:
                      isSaving || Platform.OS === "web"
                        ? 0.5
                        : pressed
                          ? 0.7
                          : 1,
                  },
                ]}
              >
                <ThemedText type="smallBold">
                  {formatReminderTime(reminderPreferences.time)}
                </ThemedText>
              </Pressable>
            </View>

            {isTimePickerVisible && Platform.OS !== "web" && (
              <DateTimePicker
                accentColor={accentColor}
                mode="time"
                onDismiss={() => setIsTimePickerVisible(false)}
                onValueChange={(_event, selectedTime) => {
                  setReminderPreferences((current) => ({
                    ...current,
                    time: formatReminderTimeValue(selectedTime),
                  }));
                  setStatusMessage(null);
                  setErrorMessage(null);
                  if (Platform.OS === "android") {
                    setIsTimePickerVisible(false);
                  }
                }}
                presentation={
                  Platform.OS === "android" ? "dialog" : "inline"
                }
                themeVariant={theme.text === "#ffffff" ? "dark" : "light"}
                value={reminderTimeToDate(reminderPreferences.time)}
              />
            )}

            <Pressable
              accessibilityRole="button"
              disabled={
                isSaving ||
                isLoading ||
                Platform.OS === "web" ||
                !hasReminderPreferenceChanges
              }
              onPress={() => void handleSaveReminderPreferences()}
              style={({ pressed }) => [
                styles.saveButton,
                {
                  backgroundColor: accentColor,
                  opacity:
                    isSaving ||
                    isLoading ||
                    Platform.OS === "web" ||
                    !hasReminderPreferenceChanges
                      ? 0.5
                      : pressed
                        ? 0.7
                        : 1,
                },
              ]}
            >
              <ThemedText style={styles.saveButtonText}>
                {isSaving ? "Saving..." : "Save timing"}
              </ThemedText>
            </Pressable>
          </ThemedView>

          {Platform.OS === "web" && (
            <ThemedText
              type="small"
              themeColor="textSecondary"
              style={styles.message}
            >
              Reminder settings are available in the Android and iOS apps.
            </ThemedText>
          )}

          {(statusMessage || errorMessage) && (
            <ThemedText
              accessibilityRole={errorMessage ? "alert" : undefined}
              style={[styles.message, { color: messageColor }]}
            >
              {errorMessage ?? statusMessage}
            </ThemedText>
          )}
        </View>
      </ScrollView>
    </ThemedView>
  );
}

function ReminderDayOption({
  day,
  disabled,
  onPress,
  selected,
  theme,
  title,
}: {
  day: CollectionReminderDay;
  disabled: boolean;
  onPress: () => void;
  selected: boolean;
  theme: ReturnType<typeof useTheme>;
  title: string;
}) {
  const accentColor = theme.text === "#ffffff" ? "#81C784" : "#2E7D32";

  return (
    <Pressable
      accessibilityLabel={`${title} collection reminder`}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.dayOption,
        {
          backgroundColor: selected
            ? theme.backgroundSelected
            : theme.background,
          borderColor: selected ? accentColor : theme.backgroundSelected,
          opacity: pressed ? 0.7 : disabled ? 0.5 : 1,
        },
      ]}
      testID={`reminder-day-${day}`}
    >
      <ThemedText type="smallBold">{title}</ThemedText>
    </Pressable>
  );
}

function formatReminderTime(time: string): string {
  return reminderTimeToDate(time).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatReminderTimeValue(date: Date): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function reminderTimeToDate(time: string): Date {
  const [hours, minutes] = time.split(":").map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    alignItems: "center",
  },
  container: {
    width: "100%",
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.four,
  },
  title: {
    fontSize: 36,
    lineHeight: 42,
  },
  intro: {
    marginTop: Spacing.two,
    marginBottom: Spacing.five,
  },
  settingCard: {
    alignItems: "center",
    borderRadius: 12,
    flexDirection: "row",
    gap: Spacing.three,
    justifyContent: "space-between",
    padding: Spacing.three,
  },
  settingCopy: {
    flex: 1,
  },
  description: {
    marginTop: Spacing.one,
  },
  preferencesCard: {
    borderRadius: 12,
    marginTop: Spacing.three,
    padding: Spacing.three,
  },
  dayOptions: {
    flexDirection: "row",
    gap: Spacing.two,
    marginTop: Spacing.three,
  },
  dayOption: {
    alignItems: "center",
    borderRadius: 10,
    borderWidth: 1,
    flex: 1,
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: Spacing.two,
  },
  timeRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: Spacing.three,
  },
  timeButton: {
    alignItems: "center",
    borderRadius: 10,
    borderWidth: 1,
    minWidth: 100,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  saveButton: {
    alignItems: "center",
    borderRadius: 10,
    justifyContent: "center",
    marginTop: Spacing.three,
    minHeight: 48,
  },
  saveButtonText: {
    color: "#ffffff",
    fontWeight: "600",
  },
  message: {
    marginTop: Spacing.three,
  },
});
