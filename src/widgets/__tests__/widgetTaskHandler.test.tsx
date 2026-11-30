import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { WidgetTaskHandlerProps } from "react-native-android-widget";
import type { Property } from "@/types/Property";
import type { Collection } from "@/types/Collection";
import { widgetTaskHandler } from "@/widgets/widgetTaskHandler";
import { refreshCollectionsIfDue } from "@/services/collectionRefresh";
import { getActiveProperty } from "@/services/properties";

jest.mock("@/services/collectionRefresh", () => ({
  refreshCollectionsIfDue: jest.fn(),
}));
jest.mock("@/services/properties", () => ({
  getActiveProperty: jest.fn(),
}));
jest.mock("@/widgets/NextCollectionWidget", () => ({
  NextCollectionWidget: "NextCollectionWidget",
}));

const property: Property = {
  uprn: "111",
  address: "One Street",
  postcode: "AA1 1AA",
};
const collection: Collection = {
  id: 1,
  title: "Refuse",
  start: "2099-01-01",
};
const screenInfo = {
  screenHeightDp: 800,
  screenWidthDp: 400,
  density: 1,
  densityDpi: 160,
  fontScale: 1,
};

function makeHandlerProps(
  widgetName = "NextCollectionSmall",
  widgetAction: WidgetTaskHandlerProps["widgetAction"] = "WIDGET_ADDED"
) {
  return {
    widgetAction,
    widgetInfo: {
      widgetName,
      widgetId: 1,
      height: 100,
      width: 100,
      screenInfo,
    },
    renderWidget: jest.fn(),
  } satisfies WidgetTaskHandlerProps;
}

describe("widget task handler", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders a clear schedule when no property is active", async () => {
    jest.mocked(getActiveProperty).mockResolvedValue(null);
    jest.mocked(refreshCollectionsIfDue).mockResolvedValue([]);
    const props = makeHandlerProps();

    await widgetTaskHandler(props);

    expect(refreshCollectionsIfDue).toHaveBeenCalledWith(undefined);
    expect(props.renderWidget).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "NextCollectionWidget",
        props: { collection: null, size: "small" },
      })
    );
  });

  it("does not render a stale schedule after the active property changes", async () => {
    jest
      .mocked(getActiveProperty)
      .mockResolvedValueOnce(property)
      .mockResolvedValueOnce({
        ...property,
        uprn: "222",
        address: "Two Street",
      });
    jest.mocked(refreshCollectionsIfDue).mockResolvedValue([collection]);
    const props = makeHandlerProps("NextCollectionMedium", "WIDGET_UPDATE");

    await widgetTaskHandler(props);

    expect(refreshCollectionsIfDue).toHaveBeenCalledWith("111");
    expect(props.renderWidget).not.toHaveBeenCalled();
  });

  it("shows an unavailable state if the initial refresh fails", async () => {
    jest.mocked(getActiveProperty).mockResolvedValue(property);
    jest
      .mocked(refreshCollectionsIfDue)
      .mockRejectedValue(new Error("network unavailable"));
    const props = makeHandlerProps("NextCollection", "WIDGET_ADDED");
    jest.spyOn(console, "error").mockImplementation(() => {});

    await widgetTaskHandler(props);

    expect(props.renderWidget).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "NextCollectionWidget",
        props: { collection: null, unavailable: true, size: "large" },
      })
    );
  });

  it("does not overwrite an existing widget on a failed background update", async () => {
    jest.mocked(getActiveProperty).mockResolvedValue(property);
    jest
      .mocked(refreshCollectionsIfDue)
      .mockRejectedValue(new Error("network unavailable"));
    const props = makeHandlerProps("NextCollection", "WIDGET_UPDATE");
    jest.spyOn(console, "error").mockImplementation(() => {});

    await widgetTaskHandler(props);

    expect(props.renderWidget).not.toHaveBeenCalled();
  });
});
