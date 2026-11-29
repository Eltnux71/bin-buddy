import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { NextCollectionCard } from "../components/next-collection-card";
import { UpcomingCollectionCard } from "../components/upcoming-collection-card";
import { useCollectionSchedule } from "@/hooks/use-collection-schedule";

export default function App() {
  const {
    activeProperty,
    collections,
    error,
    isLoading,
    isRefreshing,
    refresh: onRefresh,
  } = useCollectionSchedule();
  const upcomingCollections = collections ?? [];
  const nextCollection = upcomingCollections[0];
  const remainingCollections = upcomingCollections.slice(1);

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
