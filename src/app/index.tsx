import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Pressable,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { NextCollectionCard } from "../components/next-collection-card";
import { UpcomingCollectionCard } from "../components/upcoming-collection-card";
import {
  getCachedCollections,
  refreshCollections,
  refreshCollectionsIfDue,
} from "@/services/collectionRefresh";
import { requestNotificationPermissions } from "@/services/notifications";
import { getActiveProperty } from "@/services/properties";
import type { Collection } from "../types/Collection";
import type { Property } from "@/types/Property";

export default function App() {
  const [collections, setCollections] = useState<Collection[] | null>(null);
  const [activeProperty, setActiveProperty] = useState<Property | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isMounted = useRef(false);
  const hasInitialized = useRef(false);
  const refreshInProgress = useRef(false);
  const pendingRefresh = useRef<{
    forceRefresh: boolean;
    showRefreshIndicator: boolean;
  } | null>(null);
  const refreshRequestId = useRef(0);
  const refreshScheduleRef = useRef<
    (forceRefresh?: boolean, showRefreshIndicator?: boolean) => Promise<void>
  >(async () => {});
  const hasRequestedNotificationPermissions = useRef(false);
  const activePropertyRef = useRef<Property | null>(null);

  const refreshSchedule = useCallback(
    async (forceRefresh = false, showRefreshIndicator = false) => {
      const requestId = ++refreshRequestId.current;
      if (refreshInProgress.current) {
        const existingPending = pendingRefresh.current;
        pendingRefresh.current = {
          forceRefresh: forceRefresh || existingPending?.forceRefresh === true,
          showRefreshIndicator:
            showRefreshIndicator ||
            existingPending?.showRefreshIndicator === true,
        };
        if (showRefreshIndicator && isMounted.current) {
          setIsRefreshing(true);
          setError(null);
        }
        return;
      }

      refreshInProgress.current = true;
      if (showRefreshIndicator && isMounted.current) {
        setIsRefreshing(true);
      }
      if (isMounted.current) {
        setError(null);
      }

      try {
        const data = forceRefresh
          ? await refreshCollections()
          : await refreshCollectionsIfDue();
        if (isMounted.current && requestId === refreshRequestId.current) {
          setCollections(data);
        }
      } catch (refreshError) {
        console.error("Failed to refresh collections:", refreshError);
        if (isMounted.current && requestId === refreshRequestId.current) {
          setError(getCollectionLoadErrorMessage());
        }
      } finally {
        refreshInProgress.current = false;
        if (
          isMounted.current &&
          showRefreshIndicator &&
          requestId === refreshRequestId.current
        ) {
          setIsRefreshing(false);
        }

        const nextRefresh = pendingRefresh.current;
        pendingRefresh.current = null;
        if (nextRefresh) {
          setTimeout(() => {
            void refreshScheduleRef.current(
              nextRefresh.forceRefresh,
              nextRefresh.showRefreshIndicator
            );
          }, 0);
        }
      }
    },
    []
  );
  useEffect(() => {
    refreshScheduleRef.current = refreshSchedule;
  }, [refreshSchedule]);

  const onRefresh = useCallback(() => {
    if (!activeProperty) return;
    void refreshSchedule(true, true);
  }, [activeProperty, refreshSchedule]);

  const upcomingCollections = collections ?? [];
  const nextCollection = upcomingCollections[0];
  const remainingCollections = upcomingCollections.slice(1);

  useEffect(() => {
    isMounted.current = true;
    const appStateSubscription = AppState.addEventListener(
      "change",
      (nextAppState) => {
        if (
          nextAppState === "active" &&
          hasInitialized.current &&
          activeProperty
        ) {
          void refreshSchedule();
        }
      }
    );

    return () => {
      isMounted.current = false;
      appStateSubscription.remove();
    };
  }, [activeProperty, refreshSchedule]);

  useFocusEffect(
    useCallback(() => {
      let isFocused = true;

      const initialiseApp = async () => {
        try {
          const property = await getActiveProperty();
          if (!isFocused) return;

          if (property?.uprn !== activePropertyRef.current?.uprn) {
            setError(null);
          }
          activePropertyRef.current = property;
          setActiveProperty(property);
          if (!property) {
            setCollections([]);
            setError(null);
            setIsLoading(false);
            await refreshSchedule();
            hasInitialized.current = true;
            return;
          }

          const cachedCollections = await getCachedCollections();
          if (!isFocused) return;
          if (cachedCollections !== null) {
            setCollections(cachedCollections);
            setIsLoading(false);
          } else {
            setCollections(null);
            setIsLoading(true);
          }

          if (!hasRequestedNotificationPermissions.current) {
            hasRequestedNotificationPermissions.current = true;
            try {
              await requestNotificationPermissions();
            } catch (permissionError) {
              console.error(
                "Failed to request notification permissions:",
                permissionError
              );
            }
          }

          if (!isFocused) return;
          await refreshSchedule(false, cachedCollections !== null);
          if (isFocused) {
            setIsLoading(false);
            hasInitialized.current = true;
          }
        } catch (loadError) {
          console.error("Failed to load collections:", loadError);
          if (isFocused) {
            setError(getCollectionLoadErrorMessage());
            setIsLoading(false);
            hasInitialized.current = true;
          }
        }
      };

      void initialiseApp();
      return () => {
        isFocused = false;
      };
    }, [refreshSchedule])
  );

  return (
    <View style={styles.container}>
      <FlatList
        contentContainerStyle={styles.listContent}
        data={remainingCollections}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => <UpcomingCollectionCard collection={item} />}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <Text style={styles.title}>Bin Buddy</Text>
            {activeProperty && (
              <Text style={styles.propertyAddress}>
                {activeProperty.address}
              </Text>
            )}
            {nextCollection && (
              <NextCollectionCard collection={nextCollection} />
            )}
            {error && collections !== null && (
              <ErrorNotice
                hasSavedCollections={collections.length > 0}
                message={error}
                onRetry={onRefresh}
              />
            )}
          </View>
        }
        ListEmptyComponent={
          nextCollection ? undefined : (
            <View style={styles.emptyState}>
              {!activeProperty ? (
                <>
                  <Text style={styles.emptyTitle}>
                    Add a property to get started
                  </Text>
                  <Text style={styles.emptyMessage}>
                    Choose an address in the Properties tab to see its
                    collection schedule.
                  </Text>
                </>
              ) : isLoading || isRefreshing ? (
                <>
                  <ActivityIndicator color="#4CAF50" size="large" />
                  <Text style={styles.emptyTitle}>Loading collections...</Text>
                </>
              ) : error && collections === null ? (
                <>
                  <Text style={styles.emptyTitle}>Collections unavailable</Text>
                  <Text style={styles.emptyMessage}>
                    Check your internet connection, then try again.
                  </Text>
                  <RetryButton onPress={onRefresh} />
                </>
              ) : (
                <>
                  <Text style={styles.emptyTitle}>No upcoming collections</Text>
                  <Text style={styles.emptyMessage}>
                    There are no collection dates available right now.
                  </Text>
                </>
              )}
            </View>
          )
        }
        onRefresh={onRefresh}
        refreshing={isRefreshing}
        alwaysBounceVertical
      />
    </View>
  );
}

function getCollectionLoadErrorMessage(): string {
  return Platform.OS === "web"
    ? "The council blocks browser-based collection requests. Use the iOS or Android app to view schedules."
    : "Couldn't update collection dates. Check your connection and try again.";
}

function ErrorNotice({
  hasSavedCollections,
  message,
  onRetry,
}: {
  hasSavedCollections: boolean;
  message: string;
  onRetry: () => void;
}) {
  return (
    <View style={styles.errorNotice}>
      <View style={styles.errorCopy}>
        <Text style={styles.errorTitle}>Refresh failed</Text>
        <Text style={styles.errorMessage}>
          {message}{" "}
          {hasSavedCollections
            ? "Your saved schedule is still shown."
            : "No saved collection dates are available."}
        </Text>
      </View>
      <RetryButton onPress={onRetry} />
    </View>
  );
}

function RetryButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
    >
      <Text style={styles.retryButtonText}>Try again</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
  },
  listContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    marginBottom: 20,
    color: "#ffffff",
  },
  propertyAddress: {
    color: "#b3b3b3",
    fontSize: 14,
    marginTop: -12,
    marginBottom: 16,
  },
  listHeader: {
    paddingBottom: 5,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  emptyTitle: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "600",
    marginTop: 12,
    textAlign: "center",
  },
  emptyMessage: {
    color: "#b3b3b3",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
    textAlign: "center",
  },
  errorNotice: {
    alignItems: "center",
    backgroundColor: "#2b1d1d",
    borderColor: "#743737",
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    marginBottom: 12,
    padding: 14,
  },
  errorCopy: {
    flex: 1,
  },
  errorTitle: {
    color: "#ffb4ab",
    fontSize: 14,
    fontWeight: "600",
  },
  errorMessage: {
    color: "#e6c6c2",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  retryButton: {
    alignItems: "center",
    backgroundColor: "#2E7D32",
    borderRadius: 8,
    justifyContent: "center",
    minHeight: 40,
    paddingHorizontal: 14,
  },
  retryButtonText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
  pressed: {
    opacity: 0.75,
  },
});
