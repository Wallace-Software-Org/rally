import { describe, it, expect } from "vitest";
import { useRef } from "react";
import { render, fireEvent } from "@testing-library/react";
import {
  hasMoreToRight,
  useScrollMoreRight,
} from "@/hooks/use-scroll-more-right";

describe("hasMoreToRight", () => {
  it("shows the affordance when overflowing and not at the end", () => {
    expect(
      hasMoreToRight({ scrollWidth: 600, clientWidth: 300, scrollLeft: 0 }),
    ).toBe(true);
    expect(
      hasMoreToRight({ scrollWidth: 600, clientWidth: 300, scrollLeft: 150 }),
    ).toBe(true);
  });

  it("hides it when everything fits", () => {
    expect(
      hasMoreToRight({ scrollWidth: 300, clientWidth: 300, scrollLeft: 0 }),
    ).toBe(false);
    // Subpixel rounding is not overflow.
    expect(
      hasMoreToRight({ scrollWidth: 300.6, clientWidth: 300, scrollLeft: 0 }),
    ).toBe(false);
  });

  it("hides it when scrolled fully right", () => {
    expect(
      hasMoreToRight({ scrollWidth: 600, clientWidth: 300, scrollLeft: 300 }),
    ).toBe(false);
    expect(
      hasMoreToRight({ scrollWidth: 600, clientWidth: 300, scrollLeft: 299.5 }),
    ).toBe(false);
  });
});

function Probe({
  scrollWidth,
  clientWidth,
}: {
  scrollWidth: number;
  clientWidth: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const more = useScrollMoreRight(ref);
  return (
    <div>
      <div
        data-testid="scroller"
        ref={(el) => {
          if (el) {
            Object.defineProperty(el, "scrollWidth", {
              value: scrollWidth,
              configurable: true,
            });
            Object.defineProperty(el, "clientWidth", {
              value: clientWidth,
              configurable: true,
            });
          }
          ref.current = el;
        }}
      />
      <span data-testid="more">{String(more)}</span>
    </div>
  );
}

describe("useScrollMoreRight", () => {
  it("measures on mount and on scroll", () => {
    const { getByTestId } = render(
      <Probe scrollWidth={600} clientWidth={300} />,
    );
    expect(getByTestId("more")).toHaveTextContent("true");
    const scroller = getByTestId("scroller");
    scroller.scrollLeft = 300;
    fireEvent.scroll(scroller);
    expect(getByTestId("more")).toHaveTextContent("false");
    scroller.scrollLeft = 100;
    fireEvent.scroll(scroller);
    expect(getByTestId("more")).toHaveTextContent("true");
  });

  it("stays off when the row fits", () => {
    const { getByTestId } = render(
      <Probe scrollWidth={300} clientWidth={300} />,
    );
    expect(getByTestId("more")).toHaveTextContent("false");
  });
});
