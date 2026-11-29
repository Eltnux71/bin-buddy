import type { Collection } from "@/types/Collection";
import type { WidgetTaskHandlerProps } from "react-native-android-widget";
import { NextCollectionWidget } from "./NextCollectionWidget";
import { getNextCollection } from "@/utils/collections";
import { refreshCollectionsIfDue } from "@/services/collectionRefresh";

export async function widgetTaskHandler({
  widgetAction,
  renderWidget,
}: WidgetTaskHandlerProps): Promise<void> {
  if (
    widgetAction !== "WIDGET_ADDED" &&
    widgetAction !== "WIDGET_UPDATE"
  ) {
    return;
  }

  let collection: Collection | null;

  try {
    const collections = await refreshCollectionsIfDue();
    collection = getNextCollection(collections);
  } catch (error) {
    console.error("Failed to update the home-screen widget:", error);
    if (widgetAction === "WIDGET_ADDED") {
      renderWidget(<NextCollectionWidget collection={null} unavailable />);
    }
    return;
  }

  renderWidget(<NextCollectionWidget collection={collection} />);
}
