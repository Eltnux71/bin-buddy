import { isValidElement, type ReactNode } from "react";
import { describe, expect, it, jest } from "@jest/globals";
import { NextCollectionWidget } from "@/widgets/NextCollectionWidget";

jest.mock("react-native-android-widget", () => ({
  FlexWidget: "FlexWidget",
  TextWidget: "TextWidget",
}));

interface WidgetElementProps {
  children?: ReactNode;
  text?: string;
  maxLines?: number;
  truncate?: string;
}

interface WidgetElement {
  type: unknown;
  props: WidgetElementProps;
}

function getWidgetElements(node: ReactNode): WidgetElement[] {
  if (Array.isArray(node)) {
    return node.flatMap(getWidgetElements);
  }
  if (!isValidElement<WidgetElementProps>(node)) return [];

  return [
    { type: node.type, props: node.props },
    ...getWidgetElements(node.props.children),
  ];
}

describe("NextCollectionWidget layouts", () => {
  it.each([
    ["small", "Update failed"],
    ["medium", "Unavailable"],
    ["large", "Update failed"],
  ] as const)("renders unavailable state in the %s layout", (size, text) => {
    const widget = NextCollectionWidget({
      collection: null,
      unavailable: true,
      size,
    });
    const elements = getWidgetElements(widget);

    expect(elements[0]?.type).toBe("FlexWidget");
    expect(elements.map((element) => element.props.text)).toContain(text);
  });

  it.each([
    ["small", "No collection"],
    ["medium", "No collection"],
    ["large", "Schedule is clear"],
  ] as const)("renders an empty schedule in the %s layout", (size, text) => {
    const widget = NextCollectionWidget({ collection: null, size });
    const elements = getWidgetElements(widget);

    expect(elements.map((element) => element.props.text)).toContain(text);
  });

  it("uses bounded display labels for long council titles in every layout", () => {
    const longTitle = `Recycling ${"garden material ".repeat(3)}`;

    for (const size of ["small", "medium", "large"] as const) {
      const widget = NextCollectionWidget({
        collection: { id: 1, title: longTitle, start: "2099-01-01" },
        size,
      });
      const elements = getWidgetElements(widget);
      const textElements = elements.filter(
        (element) => element.type === "TextWidget"
      );

      expect(elements.map((element) => element.props.text)).not.toContain(
        longTitle
      );
      expect(
        textElements.some(
          (element) =>
            element.props.maxLines === 1 && element.props.truncate === "END"
        )
      ).toBe(true);
    }
  });
});
