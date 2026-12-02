import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { MapPinIcon } from "@/components/ui/icons";

describe("MapPinIcon", () => {
  it("defaults to the 8x10 pin used on cards and the map popup", () => {
    const { container } = render(<MapPinIcon />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("width", "8");
    expect(svg).toHaveAttribute("height", "10");
    expect(svg).toHaveClass("flex-none");
  });

  it("keeps flex-none and adds caller classes (detail page teal hover)", () => {
    const { container } = render(
      <MapPinIcon size={12} className="text-brand-teal/70" />,
    );
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("height", "12");
    expect(svg).toHaveClass("flex-none", "text-brand-teal/70");
  });
});
