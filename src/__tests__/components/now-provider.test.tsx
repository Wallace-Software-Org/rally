import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import NowProvider from "@/components/ui/now-provider";
import { useNow, NOW_TICK_MS } from "@/hooks/use-now";

function ShowNow() {
  return <span data-testid="now">{useNow()}</span>;
}

afterEach(() => vi.useRealTimers());

describe("NowProvider / useNow", () => {
  it("renders the server's request time first, so hydration matches", () => {
    vi.useFakeTimers();
    vi.setSystemTime(5_000_000);
    render(
      <NowProvider now={1_000}>
        <ShowNow />
      </NowProvider>,
    );
    // First render: exactly the value the server rendered with.
    expect(screen.getByTestId("now")).toHaveTextContent("1000");
  });

  it("switches to the browser clock after mount, then ticks", () => {
    vi.useFakeTimers();
    vi.setSystemTime(5_000_000);
    render(
      <NowProvider now={1_000}>
        <ShowNow />
      </NowProvider>,
    );
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(screen.getByTestId("now")).toHaveTextContent("5000000");

    act(() => {
      vi.advanceTimersByTime(NOW_TICK_MS);
    });
    expect(screen.getByTestId("now")).toHaveTextContent(String(5_000_000 + NOW_TICK_MS));
  });

  it("falls back to a stable time outside a provider", () => {
    vi.useFakeTimers();
    vi.setSystemTime(42_000);
    const { rerender } = render(<ShowNow />);
    vi.setSystemTime(99_000);
    rerender(<ShowNow />);
    expect(screen.getByTestId("now")).toHaveTextContent("42000");
  });
});
