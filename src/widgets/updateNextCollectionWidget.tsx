import { Platform } from "react-native";
import { requestWidgetUpdate } from "react-native-android-widget";
import type { Collection } from "@/types/Collection";
import { NextCollectionWidget } from "./NextCollectionWidget";

export async function updateNextCollectionWidget(
  collections: Collection[]
): Promise<void> {
  if (Platform.OS !== "android") return;

  await requestWidgetUpdate({
    widgetName: "NextCollection",
    renderWidget: () => (
      <NextCollectionWidget collection={collections[0] ?? null} />
    ),
  });
}
