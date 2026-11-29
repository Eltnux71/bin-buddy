import { Platform } from "react-native";
import Constants, { AppOwnership } from "expo-constants";
import { requestWidgetUpdate } from "react-native-android-widget";
import type { Collection } from "@/types/Collection";
import { NextCollectionWidget } from "./NextCollectionWidget";

export async function updateNextCollectionWidget(
  collections: Collection[]
): Promise<void> {
  if (
    Platform.OS !== "android" ||
    Constants.appOwnership === AppOwnership.Expo
  ) {
    return;
  }

  const widgetSizes = [
    { widgetName: "NextCollectionSmall", size: "small" as const },
    { widgetName: "NextCollectionMedium", size: "medium" as const },
    { widgetName: "NextCollection", size: "large" as const },
  ];

  await Promise.all(
    widgetSizes.map(({ widgetName, size }) =>
      requestWidgetUpdate({
        widgetName,
        renderWidget: () => (
          <NextCollectionWidget
            collection={collections[0] ?? null}
            size={size}
          />
        ),
      })
    )
  );
}
