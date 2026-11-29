import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { AppState, Platform } from "react-native";

import {
  getCachedCollections,
  refreshCollections,
  refreshCollectionsIfDue,
} from "@/services/collectionRefresh";
import { getActiveProperty } from "@/services/properties";
import type { Collection } from "@/types/Collection";
import type { Property } from "@/types/Property";

export function useCollectionSchedule() {
  const [collections, setCollections] = useState<Collection[] | null>(null);
  const [activeProperty, setActiveProperty] = useState<Property | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const isFocused = useRef(false);
  const hasInitialized = useRef(false);
  const activePropertyRef = useRef<Property | null>(null);

  const refreshSchedule = useCallback(
    async (forceRefresh = false, showRefreshIndicator = false) => {
      const currentRequestId = ++requestId.current;
      const isCurrentRequest = () =>
        requestId.current === currentRequestId && isFocused.current;

      if (showRefreshIndicator) {
        setIsRefreshing(true);
      }

      try {
        const property = await getActiveProperty();
        if (!isCurrentRequest()) return;

        const propertyChanged =
          activePropertyRef.current?.uprn !== property?.uprn;
        activePropertyRef.current = property;
        setActiveProperty(property);

        if (!property) {
          setCollections([]);
          setError(null);
          setIsLoading(false);
          await refreshCollectionsIfDue();
          if (isCurrentRequest()) hasInitialized.current = true;
          return;
        }

        if (propertyChanged) {
          setCollections(null);
          setIsLoading(true);
          setError(null);
        }

        if (!forceRefresh || propertyChanged) {
          const cachedCollections = await getCachedCollections(property.uprn);
          if (!isCurrentRequest()) return;

          const latestProperty = await getActiveProperty();
          if (!isCurrentRequest()) return;
          if (latestProperty?.uprn !== property.uprn) return;

          if (cachedCollections !== null) {
            setCollections(cachedCollections);
            setIsLoading(false);
          } else {
            setCollections(null);
            setIsLoading(true);
          }
        }

        setError(null);
        const refreshedCollections = forceRefresh
          ? await refreshCollections(property.uprn)
          : await refreshCollectionsIfDue(property.uprn);
        if (!isCurrentRequest()) return;

        const latestProperty = await getActiveProperty();
        if (!isCurrentRequest()) return;
        if (latestProperty?.uprn !== property.uprn) return;

        activePropertyRef.current = latestProperty;
        setActiveProperty(latestProperty);
        setCollections(refreshedCollections);
        setIsLoading(false);
        setError(null);
        hasInitialized.current = true;
      } catch (refreshError) {
        console.error("Failed to refresh collections:", refreshError);
        if (isCurrentRequest()) {
          setError(getCollectionLoadErrorMessage());
          setIsLoading(false);
          hasInitialized.current = true;
        }
      } finally {
        if (isCurrentRequest()) {
          setIsRefreshing(false);
        }
      }
    },
    []
  );

  useFocusEffect(
    useCallback(() => {
      isFocused.current = true;
      hasInitialized.current = false;
      void refreshSchedule();

      return () => {
        isFocused.current = false;
        requestId.current += 1;
      };
    }, [refreshSchedule])
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextAppState) => {
      if (
        nextAppState === "active" &&
        isFocused.current &&
        hasInitialized.current
      ) {
        void refreshSchedule();
      }
    });

    return () => subscription.remove();
  }, [refreshSchedule]);

  const refresh = useCallback(() => {
    if (activePropertyRef.current) {
      void refreshSchedule(true, true);
    }
  }, [refreshSchedule]);

  return {
    activeProperty,
    collections,
    error,
    isLoading,
    isRefreshing,
    refresh,
  };
}

function getCollectionLoadErrorMessage(): string {
  return Platform.OS === "web"
    ? "The council blocks browser-based collection requests. Use the iOS or Android app to view schedules."
    : "Couldn't update collection dates. Check your connection and try again.";
}
