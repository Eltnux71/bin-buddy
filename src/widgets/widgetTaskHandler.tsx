import type { Collection } from "@/types/Collection";
import type { WidgetTaskHandlerProps } from "react-native-android-widget";
import { NextCollectionWidget } from "./NextCollectionWidget";
import { getNextCollection } from "@/utils/collections";
import { refreshCollectionsIfDue } from "@/services/collectionRefresh";

export async function widgetTaskHandler({
  widgetAction,
  renderWidget,
  widgetInfo,
}: WidgetTaskHandlerProps): Promise<void> {
  if (
    widgetAction !== "WIDGET_ADDED" &&
    widgetAction !== "WIDGET_UPDATE" &&
    widgetAction !== "WIDGET_RESIZED"
  ) {
    return;
  }

  let collection: Collection | null;
  const size =
    widgetInfo.widgetName === "NextCollectionSmall"
      ? "small"
      : widgetInfo.widgetName === "NextCollectionMedium"
        ? "medium"
        : "large";

  try {
    const collections = await refreshCollectionsIfDue();
    collection = getNextCollection(collections);
  } catch (error) {
    console.error("Failed to update the home-screen widget:", error);
    if (widgetAction === "WIDGET_ADDED") {
      renderWidget(
        <NextCollectionWidget collection={null} unavailable size={size} />
      );
    }
    return;
  }

  renderWidget(<NextCollectionWidget collection={collection} size={size} />);
}
