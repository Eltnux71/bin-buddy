import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { BottomTabInset, MaxContentWidth, Spacing } from "@/constants/theme";
import { searchProperties } from "@/services/councilApi";
import {
  clearCollectionIntegrations,
  refreshCollectionsIfDue,
} from "@/services/collectionRefresh";
import {
  getActiveProperty,
  getSavedProperties,
  removeSavedProperty,
  saveAndSelectProperty,
  selectSavedProperty,
} from "@/services/properties";
import { useTheme } from "@/hooks/use-theme";
import type { Property, PropertyAddress } from "@/types/Property";

export default function PropertiesScreen() {
  const safeAreaInsets = useSafeAreaInsets();
  const theme = useTheme();
  const accentColor = theme.text === "#ffffff" ? "#81C784" : "#2E7D32";
  const errorColor = theme.text === "#ffffff" ? "#FFB4AB" : "#B3261E";
  const [properties, setProperties] = useState<Property[]>([]);
  const [activeProperty, setActiveProperty] = useState<Property | null>(null);
  const [isLoadingProperties, setIsLoadingProperties] = useState(true);
  const [postcode, setPostcode] = useState("");
  const [searchedPostcode, setSearchedPostcode] = useState("");
  const [searchResults, setSearchResults] = useState<PropertyAddress[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [propertyToRemove, setPropertyToRemove] = useState<string | null>(null);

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

  const reloadProperties = async () => {
    const [savedProperties, selectedProperty] = await Promise.all([
      getSavedProperties(),
      getActiveProperty(),
    ]);
    setProperties(savedProperties);
    setActiveProperty(selectedProperty);
  };

  useEffect(() => {
    let isMounted = true;

    void Promise.all([getSavedProperties(), getActiveProperty()])
      .then(([savedProperties, selectedProperty]) => {
        if (isMounted) {
          setProperties(savedProperties);
          setActiveProperty(selectedProperty);
        }
      })
      .catch((error: unknown) => {
        console.error("Failed to load saved properties:", error);
        if (isMounted) {
          setActionError(
            "Couldn't load your saved properties. Please try again."
          );
        }
      })
      .finally(() => {
        if (isMounted) setIsLoadingProperties(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const handleSearch = async () => {
    if (isLoadingProperties || isSearching || isUpdating) return;
    const normalizedPostcode = postcode
      .trim()
      .toUpperCase()
      .replace(/\s+/g, " ");
    if (!normalizedPostcode) {
      setSearchError("Enter a postcode to search for your address.");
      setSearchResults([]);
      return;
    }

    setSearchError(null);
    setActionError(null);
    setActionMessage(null);
    setSearchResults([]);
    setSearchedPostcode(normalizedPostcode);
    setIsSearching(true);

    try {
      const results = await searchProperties(normalizedPostcode);
      setSearchResults(results);
      if (results.length === 0) {
        setSearchError("No addresses were found for that postcode.");
      }
    } catch (error) {
      console.error("Failed to search for properties:", error);
      setSearchError(
        Platform.OS === "web"
          ? "The council blocks browser-based address lookups. Use the iOS or Android app to add a property."
          : "Couldn't search addresses. Check your connection and try again."
      );
    } finally {
      setIsSearching(false);
    }
  };

  const handleSaveProperty = async (address: PropertyAddress) => {
    const property: Property = {
      ...address,
      postcode: searchedPostcode,
    };

    setIsUpdating(true);
    setActionError(null);
    setActionMessage(null);
    try {
      await saveAndSelectProperty(property);
      await reloadProperties();
      setActionMessage("Property saved. Updating its collection schedule...");
      setSearchResults([]);

      try {
        await clearCollectionIntegrations();
        await refreshCollectionsIfDue(property.uprn);
        setActionMessage(
          "Property saved and its collection schedule is ready."
        );
      } catch (error) {
        console.error(
          "Failed to refresh the selected property's schedule:",
          error
        );
        setActionError(
          "Property saved, but its schedule couldn't be loaded. Open Home and try refreshing."
        );
      }
    } catch (error) {
      console.error("Failed to save the selected property:", error);
      setActionError("Couldn't save this property. Please try again.");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSelectProperty = async (property: Property) => {
    setIsUpdating(true);
    setActionError(null);
    setActionMessage(null);
    try {
      await selectSavedProperty(property.uprn);
      setActiveProperty(property);
      setActionMessage(
        "Property selected. Updating its collection schedule..."
      );
      try {
        await clearCollectionIntegrations();
        await refreshCollectionsIfDue(property.uprn);
        setActionMessage(
          "Property selected and its collection schedule is ready."
        );
      } catch (error) {
        console.error(
          "Failed to refresh the selected property's schedule:",
          error
        );
        setActionError(
          "Property selected, but its schedule couldn't be loaded. Open Home and try refreshing."
        );
      }
    } catch (error) {
      console.error("Failed to select the saved property:", error);
      setActionError("Couldn't select this property. Please try again.");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRemoveProperty = async (property: Property) => {
    const wasActive = activeProperty?.uprn === property.uprn;
    setIsUpdating(true);
    setActionError(null);
    setActionMessage(null);
    try {
      await removeSavedProperty(property.uprn);
      await reloadProperties();
      setPropertyToRemove(null);
      setActionMessage("Property removed.");

      if (wasActive) {
        try {
          await clearCollectionIntegrations();
          const nextActiveProperty = await getActiveProperty();
          await refreshCollectionsIfDue(nextActiveProperty?.uprn);
        } catch (error) {
          console.error("Failed to refresh after removing a property:", error);
          setActionError(
            "Property removed, but the active schedule couldn't be updated. Open Home and try refreshing."
          );
        }
      }
    } catch (error) {
      console.error("Failed to remove the saved property:", error);
      setActionError("Couldn't remove this property. Please try again.");
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <ThemedView style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, contentPlatformStyle]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.container}>
          <ThemedText type="title" style={styles.title}>
            Properties
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.intro}>
            Find and save the addresses whose North Northamptonshire collection
            schedules you want to follow.
          </ThemedText>

          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Saved properties
          </ThemedText>
          {isLoadingProperties ? (
            <ActivityIndicator color="#2E7D32" size="large" />
          ) : properties.length === 0 ? (
            <ThemedView type="backgroundElement" style={styles.emptyCard}>
              <ThemedText>
                No properties saved yet. Search by postcode below to get
                started.
              </ThemedText>
            </ThemedView>
          ) : (
            <View style={styles.propertyList}>
              {properties.map((property) => {
                const isActive = property.uprn === activeProperty?.uprn;
                const isConfirmingRemoval = propertyToRemove === property.uprn;

                return (
                  <ThemedView
                    key={property.uprn}
                    type="backgroundElement"
                    style={styles.propertyCard}
                  >
                    <View style={styles.propertyDetails}>
                      {isActive && (
                        <ThemedText
                          style={[styles.activeLabel, { color: accentColor }]}
                        >
                          CURRENT PROPERTY
                        </ThemedText>
                      )}
                      <ThemedText
                        type="smallBold"
                        style={styles.propertyAddress}
                      >
                        {property.address}
                      </ThemedText>
                      {property.postcode ? (
                        <ThemedText
                          type="small"
                          themeColor="textSecondary"
                          style={styles.propertyPostcode}
                        >
                          {property.postcode}
                        </ThemedText>
                      ) : (
                        <ThemedText
                          type="small"
                          themeColor="textSecondary"
                          style={styles.propertyPostcode}
                        >
                          The previous version saved this property ID but not
                          its address. Search for its postcode and select the
                          match to show the address.
                        </ThemedText>
                      )}
                    </View>

                    {isConfirmingRemoval ? (
                      <View style={styles.confirmRemove}>
                        <ThemedText type="small">
                          Remove this saved property?
                        </ThemedText>
                        <View style={styles.buttonRow}>
                          <ActionButton
                            label="Keep"
                            onPress={() => setPropertyToRemove(null)}
                            secondary
                            disabled={isUpdating}
                          />
                          <ActionButton
                            label="Remove"
                            onPress={() => void handleRemoveProperty(property)}
                            disabled={isUpdating}
                          />
                        </View>
                      </View>
                    ) : (
                      <View style={styles.buttonRow}>
                        {!isActive && (
                          <ActionButton
                            label="Use this property"
                            onPress={() => void handleSelectProperty(property)}
                            disabled={isUpdating}
                          />
                        )}
                        <ActionButton
                          label="Remove"
                          onPress={() => setPropertyToRemove(property.uprn)}
                          secondary
                          disabled={isUpdating}
                        />
                      </View>
                    )}
                  </ThemedView>
                );
              })}
            </View>
          )}

          <ThemedText type="subtitle" style={styles.sectionTitle}>
            Add a property
          </ThemedText>
          <ThemedText
            themeColor="textSecondary"
            style={styles.searchDescription}
          >
            Enter a postcode to find addresses listed by North Northamptonshire
            Council.
          </ThemedText>
          <View style={styles.searchRow}>
            <TextInput
              accessibilityLabel="Postcode"
              autoCapitalize="characters"
              autoCorrect={false}
              onChangeText={(value) => {
                setPostcode(value);
                setSearchResults([]);
                setSearchError(null);
              }}
              editable={!isLoadingProperties && !isSearching && !isUpdating}
              onSubmitEditing={() => void handleSearch()}
              placeholder="For example, NN16 8UZ"
              placeholderTextColor={theme.textSecondary}
              returnKeyType="search"
              style={[
                styles.postcodeInput,
                {
                  backgroundColor: theme.backgroundElement,
                  borderColor: theme.backgroundSelected,
                  color: theme.text,
                },
              ]}
              value={postcode}
            />
            <ActionButton
              label={isSearching ? "Searching..." : "Find"}
              onPress={() => void handleSearch()}
              disabled={isLoadingProperties || isSearching || isUpdating}
            />
          </View>
          {isSearching && (
            <ActivityIndicator
              color="#2E7D32"
              size="small"
              style={styles.searchIndicator}
            />
          )}
          {searchError && (
            <ThemedText style={[styles.errorText, { color: errorColor }]}>
              {searchError}
            </ThemedText>
          )}
          {searchResults.length > 0 && (
            <View style={styles.resultsList}>
              <ThemedText type="smallBold" style={styles.resultsTitle}>
                Select your address
              </ThemedText>
              {searchResults.map((address) => {
                const savedProperty = properties.find(
                  (property) => property.uprn === address.uprn
                );
                const isActive =
                  savedProperty !== undefined &&
                  savedProperty.uprn === activeProperty?.uprn;

                return (
                  <Pressable
                    key={address.uprn}
                    accessibilityRole="button"
                    disabled={isLoadingProperties || isUpdating || isActive}
                    onPress={() => void handleSaveProperty(address)}
                    style={({ pressed }) => [
                      styles.resultRow,
                      {
                        borderBottomColor: theme.backgroundSelected,
                        opacity: pressed || isUpdating ? 0.7 : 1,
                      },
                    ]}
                  >
                    <ThemedText style={styles.resultAddress}>
                      {address.address}
                    </ThemedText>
                    <ThemedText
                      type="smallBold"
                      style={
                        isActive
                          ? [styles.activeLabel, { color: accentColor }]
                          : [styles.resultAction, { color: accentColor }]
                      }
                    >
                      {isActive ? "CURRENT" : savedProperty ? "USE" : "ADD"}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          )}

          {(actionMessage || actionError) && (
            <ThemedView
              type="backgroundElement"
              style={[
                styles.statusCard,
                actionError && [styles.errorCard, { borderColor: errorColor }],
              ]}
            >
              <ThemedText
                style={
                  actionError
                    ? [styles.errorText, { color: errorColor }]
                    : undefined
                }
              >
                {actionError ?? actionMessage}
              </ThemedText>
            </ThemedView>
          )}
        </View>
      </ScrollView>
    </ThemedView>
  );
}

function ActionButton({
  label,
  onPress,
  disabled,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  const theme = useTheme();
  const accentColor = theme.text === "#ffffff" ? "#81C784" : "#2E7D32";

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && [styles.secondaryButton, { borderColor: accentColor }],
        disabled && styles.disabledButton,
        pressed && !disabled && styles.pressedButton,
      ]}
    >
      <ThemedText
        type="smallBold"
        style={
          secondary
            ? [styles.secondaryButtonText, { color: accentColor }]
            : styles.buttonText
        }
      >
        {label}
      </ThemedText>
    </Pressable>
  );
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
  sectionTitle: {
    fontSize: 22,
    lineHeight: 28,
    marginBottom: Spacing.three,
  },
  emptyCard: {
    borderRadius: 12,
    marginBottom: Spacing.five,
    padding: Spacing.three,
  },
  propertyList: {
    gap: Spacing.three,
    marginBottom: Spacing.five,
    width: "100%",
  },
  propertyCard: {
    borderRadius: 12,
    gap: Spacing.three,
    padding: Spacing.three,
  },
  propertyDetails: {
    gap: Spacing.one,
  },
  activeLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  propertyAddress: {
    lineHeight: 22,
  },
  propertyPostcode: {
    marginTop: Spacing.one,
  },
  buttonRow: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.two,
  },
  confirmRemove: {
    gap: Spacing.two,
  },
  searchDescription: {
    marginBottom: Spacing.three,
  },
  searchRow: {
    alignItems: "stretch",
    flexDirection: "row",
    gap: Spacing.two,
  },
  postcodeInput: {
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    fontSize: 16,
    minHeight: 48,
    paddingHorizontal: Spacing.three,
  },
  button: {
    alignItems: "center",
    backgroundColor: "#2E7D32",
    borderRadius: 8,
    justifyContent: "center",
    minHeight: 44,
    minWidth: 76,
    paddingHorizontal: Spacing.three,
  },
  secondaryButton: {
    backgroundColor: "transparent",
    borderWidth: 1,
  },
  buttonText: {
    color: "#ffffff",
  },
  secondaryButtonText: {},
  disabledButton: {
    opacity: 0.55,
  },
  pressedButton: {
    opacity: 0.75,
  },
  searchIndicator: {
    marginTop: Spacing.three,
  },
  errorText: {
    marginTop: Spacing.two,
  },
  resultsList: {
    marginTop: Spacing.four,
    width: "100%",
  },
  resultsTitle: {
    marginBottom: Spacing.two,
  },
  resultRow: {
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: Spacing.two,
    justifyContent: "space-between",
    minHeight: 54,
    paddingVertical: Spacing.two,
  },
  resultAddress: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  resultAction: {
    paddingLeft: Spacing.two,
  },
  statusCard: {
    borderRadius: 8,
    marginTop: Spacing.four,
    padding: Spacing.three,
  },
  errorCard: {
    borderWidth: 1,
  },
});
