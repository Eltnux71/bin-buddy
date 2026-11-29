import { useEffect, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { NextCollectionCard } from "../components/next-collection-card";
import { UpcomingCollectionCard } from "../components/upcoming-collection-card";
import {
  getCachedCollections,
  refreshCollectionsIfDue,
} from "@/services/collectionRefresh";
import { requestNotificationPermissions } from "@/services/notifications";
import type { Collection } from "../types/Collection";
import { getUpcomingCollections } from "@/utils/collections";

export default function App() {
  const [collections, setCollections] = useState<Collection[]>([]);
  const nextCollection = collections[0];
  const upcomingCollections = collections.slice(1);

  useEffect(() => {
    let isMounted = true;

    const initialiseApp = async () => {
      const cachedCollections = await getCachedCollections();
      if (isMounted && cachedCollections) {
        setCollections(getUpcomingCollections(cachedCollections));
      }

      try {
        await requestNotificationPermissions();
      } catch (error) {
        console.error("Failed to request notification permissions:", error);
      }

      const data = await refreshCollectionsIfDue();
      if (isMounted) {
        setCollections(data);
      }
    };

    void initialiseApp().catch((error) => {
      console.error("Failed to load collections:", error);
    });

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Bin Buddy</Text>

      {nextCollection && <NextCollectionCard collection={nextCollection} />}

      <FlatList
        style={styles.collectionList}
        data={upcomingCollections}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => <UpcomingCollectionCard collection={item} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    paddingTop: 60,
    backgroundColor: "#000000",
  },
  collectionList: {
    marginTop: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    marginBottom: 20,
    color: "#ffffff",
  },
});
