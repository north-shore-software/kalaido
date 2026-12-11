import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useAutoScroll } from "#use-auto-scroll";

interface HarnessProps {
  active?: boolean;
  content: string;
  threshold?: number;
  awayThreshold?: number;
}

function Harness({
  active = true,
  content,
  threshold,
  awayThreshold,
}: HarnessProps) {
  const { containerRef, onScroll, showScrollToEnd, scrollToEnd } =
    useAutoScroll({
      active,
      content,
      threshold,
      awayThreshold,
    });
  return (
    <div>
      <div data-testid="scroller" ref={containerRef} onScroll={onScroll} />
      {showScrollToEnd && (
        <button type="button" onClick={scrollToEnd}>
          Skip to end
        </button>
      )}
    </div>
  );
}

interface Metrics {
  scrollHeight: number;
  clientHeight: number;
  scrollTop: number;
}

function setMetrics(el: HTMLElement, metrics: Metrics) {
  for (const [key, value] of Object.entries(metrics)) {
    Object.defineProperty(el, key, {
      configurable: true,
      writable: true,
      value,
    });
  }
}

function scroller(): HTMLElement {
  return screen.getByTestId("scroller");
}

describe("useAutoScroll", () => {
  it("scrolls to the end on new content while pinned to the bottom", () => {
    const { rerender } = render(<Harness content="first" />);
    setMetrics(scroller(), {
      scrollHeight: 1000,
      clientHeight: 200,
      scrollTop: 800,
    });
    fireEvent.scroll(scroller());

    setMetrics(scroller(), {
      scrollHeight: 1200,
      clientHeight: 200,
      scrollTop: 1000,
    });
    rerender(<Harness content="second" />);

    expect(scroller().scrollTop).toBe(1200);
  });

  it("does not scroll to the end on new content after the user scrolled up", () => {
    const { rerender } = render(<Harness content="first" />);
    setMetrics(scroller(), {
      scrollHeight: 1000,
      clientHeight: 200,
      scrollTop: 0,
    });
    fireEvent.scroll(scroller());

    setMetrics(scroller(), {
      scrollHeight: 1400,
      clientHeight: 200,
      scrollTop: 0,
    });
    rerender(<Harness content="second" />);

    expect(scroller().scrollTop).toBe(0);
    expect(screen.getByRole("button", { name: "Skip to end" })).toBeTruthy();
  });

  it("shows the button for a slight scroll-up only once new content arrives below", () => {
    const { rerender } = render(
      <Harness content="first" awayThreshold={160} />,
    );
    // 100px from the bottom: past the 40px pin threshold, not yet "a bunch".
    setMetrics(scroller(), {
      scrollHeight: 1000,
      clientHeight: 200,
      scrollTop: 700,
    });
    fireEvent.scroll(scroller());
    expect(screen.queryByRole("button", { name: "Skip to end" })).toBeNull();

    // A new arrival below grows the distance slightly but stays under 160px;
    // the button appears because content arrived while scrolled up.
    setMetrics(scroller(), {
      scrollHeight: 1010,
      clientHeight: 200,
      scrollTop: 700,
    });
    rerender(<Harness content="second" awayThreshold={160} />);

    expect(scroller().scrollTop).toBe(700);
    expect(screen.getByRole("button", { name: "Skip to end" })).toBeTruthy();
  });

  it("hides the button and re-pins after scrolling back to the bottom", () => {
    const { rerender } = render(<Harness content="first" />);
    setMetrics(scroller(), {
      scrollHeight: 1000,
      clientHeight: 200,
      scrollTop: 0,
    });
    fireEvent.scroll(scroller());
    expect(screen.getByRole("button", { name: "Skip to end" })).toBeTruthy();

    setMetrics(scroller(), {
      scrollHeight: 1000,
      clientHeight: 200,
      scrollTop: 800,
    });
    fireEvent.scroll(scroller());
    expect(screen.queryByRole("button", { name: "Skip to end" })).toBeNull();

    setMetrics(scroller(), {
      scrollHeight: 1300,
      clientHeight: 200,
      scrollTop: 1100,
    });
    rerender(<Harness content="second" />);
    expect(scroller().scrollTop).toBe(1300);
  });

  it("jumps to the end when the button is clicked, then pins again", () => {
    const { rerender } = render(<Harness content="first" />);
    setMetrics(scroller(), {
      scrollHeight: 1000,
      clientHeight: 200,
      scrollTop: 0,
    });
    fireEvent.scroll(scroller());

    fireEvent.click(screen.getByRole("button", { name: "Skip to end" }));
    expect(scroller().scrollTop).toBe(1000);
    expect(screen.queryByRole("button", { name: "Skip to end" })).toBeNull();

    setMetrics(scroller(), {
      scrollHeight: 1500,
      clientHeight: 200,
      scrollTop: 1300,
    });
    rerender(<Harness content="second" />);
    expect(scroller().scrollTop).toBe(1500);
  });

  it("smooth-scrolls to the end without re-showing the button mid-jump, and yields if the user scrolls back up", () => {
    render(<Harness content="first" />);
    const el = scroller();
    const scrollToSpy = vi.fn();
    Object.defineProperty(el, "scrollTo", {
      configurable: true,
      writable: true,
      value: scrollToSpy,
    });

    setMetrics(el, { scrollHeight: 1000, clientHeight: 200, scrollTop: 100 });
    fireEvent.scroll(el);
    expect(screen.getByRole("button", { name: "Skip to end" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Skip to end" }));
    expect(scrollToSpy).toHaveBeenCalledWith({
      top: 1000,
      behavior: "smooth",
    });
    expect(screen.queryByRole("button", { name: "Skip to end" })).toBeNull();

    // Intermediate downward frame during smooth scroll does not re-enable the button.
    setMetrics(el, { scrollHeight: 1000, clientHeight: 200, scrollTop: 450 });
    fireEvent.scroll(el);
    expect(screen.queryByRole("button", { name: "Skip to end" })).toBeNull();

    // User interrupts by scrolling back up: control returns immediately.
    setMetrics(el, { scrollHeight: 1000, clientHeight: 200, scrollTop: 300 });
    fireEvent.scroll(el);
    expect(screen.getByRole("button", { name: "Skip to end" })).toBeTruthy();
  });

  it("does not scroll while inactive", () => {
    const { rerender } = render(<Harness content="first" active={false} />);
    setMetrics(scroller(), {
      scrollHeight: 1000,
      clientHeight: 200,
      scrollTop: 500,
    });

    setMetrics(scroller(), {
      scrollHeight: 1200,
      clientHeight: 200,
      scrollTop: 500,
    });
    rerender(<Harness content="second" active={false} />);

    expect(scroller().scrollTop).toBe(500);
  });
});
