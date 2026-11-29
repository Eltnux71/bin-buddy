import PagerView, {
  type PagerViewRef,
} from "@expo/ui/community/pager-view";
import { SymbolView } from "expo-symbols";
import {
  createStandardRouterNavigator,
  TabRouter,
  type NavigatorContentProps,
} from "expo-router";
import { useEffect, useRef } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  View,
  useColorScheme,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import { Colors, Spacing } from "@/constants/theme";

type TabsContentProps = NavigatorContentProps<{ title?: string }>;

const tabItems = [
  {
    name: "index",
    title: "Home",
    icon: require("@/assets/images/tabIcons/home.png"),
  },
  {
    name: "explore",
    title: "Properties",
    icon: require("@/assets/images/tabIcons/explore.png"),
  },
  {
    name: "settings",
    title: "Settings",
  },
] as const;

function TabsContent({ state, descriptors, actions }: TabsContentProps) {
  const pagerRef = useRef<PagerViewRef>(null);
  const safeAreaInsets = useSafeAreaInsets();
  const scheme = useColorScheme();
  const colors = Colors[scheme === "dark" ? "dark" : "light"];

  useEffect(() => {
    pagerRef.current?.setPage(state.index);
  }, [state.index]);

  return (
    <View style={styles.container}>
      <PagerView
        ref={pagerRef}
        initialPage={state.index}
        onPageSelected={(event) => {
          const route = state.routes[event.nativeEvent.position];
          if (route && route.name !== state.routes[state.index]?.name) {
            actions.navigate(route.name);
          }
        }}
        style={styles.pager}
      >
        {state.routes.map((route) => (
          <View key={route.key} style={styles.page}>
            {descriptors[route.key].render()}
          </View>
        ))}
      </PagerView>

      <View
        style={[
          styles.tabBar,
          {
            backgroundColor: colors.background,
            borderTopColor: colors.backgroundElement,
            paddingBottom: safeAreaInsets.bottom,
          },
        ]}
      >
        {state.routes.map((route, index) => {
          const tab = tabItems.find((item) => item.name === route.name);
          if (!tab) {
            throw new Error(
              `Missing tab presentation for route "${route.name}"`
            );
          }

          const isSelected = state.index === index;
          const iconColor = isSelected ? colors.text : colors.textSecondary;

          return (
            <Pressable
              key={route.key}
              accessibilityLabel={tab.title}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected }}
              onPress={() => actions.navigate(route.name)}
              style={({ pressed }) => [
                styles.tabButton,
                pressed && styles.pressed,
              ]}
            >
              <View
                style={[
                  styles.tabButtonContent,
                  {
                    backgroundColor: isSelected
                      ? colors.backgroundElement
                      : "transparent",
                  },
                ]}
              >
                {tab.name === "settings" ? (
                  <SymbolView
                    name={{ ios: "gear", android: "settings" }}
                    size={22}
                    tintColor={iconColor}
                  />
                ) : (
                  <Image
                    source={tab.icon}
                    style={[styles.icon, { tintColor: iconColor }]}
                  />
                )}
                <ThemedText
                  type="small"
                  themeColor={isSelected ? "text" : "textSecondary"}
                  style={styles.label}
                >
                  {tab.title}
                </ThemedText>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const Tabs = createStandardRouterNavigator(TabsContent, TabRouter);

export default function AppTabs() {
  return (
    <Tabs>
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="explore" options={{ title: "Properties" }} />
      <Tabs.Screen name="settings" options={{ title: "Settings" }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  pager: {
    flex: 1,
  },
  page: {
    flex: 1,
  },
  tabBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    paddingHorizontal: Spacing.two,
    paddingTop: Spacing.one,
  },
  tabButton: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    minHeight: 52,
  },
  tabButtonContent: {
    alignItems: "center",
    borderRadius: Spacing.three,
    gap: Spacing.half,
    justifyContent: "center",
    minWidth: 68,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  icon: {
    height: 22,
    width: 22,
  },
  label: {
    fontSize: 12,
    lineHeight: 16,
  },
  pressed: {
    opacity: 0.7,
  },
});
