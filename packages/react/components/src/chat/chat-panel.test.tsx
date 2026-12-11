import type { KalaidoChatController } from "@kalaido/hooks/use-kalaido-chat";
import { fireEvent, render, screen } from "@testing-library/react";
import type { UIMessage } from "ai";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ChatPanel } from "../chat-panel";

vi.mock("@kalaido/hooks/use-kalaidoscope-client", () => ({
  useKalaidoscopeClient: () => ({ baseURL: "http://127.0.0.1:8090" }),
}));

vi.mock("@kalaido/hooks/use-context-sources", () => ({
  useContextSources: () => ({
    types: [],
    projections: [],
    reflections: [],
    colours: [],
    loading: false,
    error: null,
  }),
}));

vi.mock("#context-picker/data", () => ({
  useFragmentSearch: () => ({ options: [], loading: false }),
}));

function makeMessage(
  id: string,
  role: "user" | "assistant",
  text: string,
): UIMessage {
  return {
    id,
    role,
    parts: [{ type: "text", text }],
  };
}

function makeController(
  messages: UIMessage[],
  sendUserMessage: KalaidoChatController["sendUserMessage"],
): KalaidoChatController {
  return {
    chatId: "chat-1",
    messages,
    status: "ready",
    isLoading: false,
    quotaHit: false,
    quotaMessage: undefined,
    sendUserMessage,
    openAndSend: vi.fn(),
    applyTimeWindow: vi.fn(),
    appendSystemNotice: vi.fn(),
    confirmRegenerate: vi.fn(),
    cancelRegenerate: vi.fn(),
    confirmFullRewrite: vi.fn(),
    cancelFullRewrite: vi.fn(),
    confirmContext: vi.fn(),
    cancelContext: vi.fn(),
    notifyContextChange: vi.fn(),
  };
}

function setMetrics(
  el: HTMLElement,
  metrics: { scrollHeight: number; clientHeight: number; scrollTop: number },
) {
  for (const [key, value] of Object.entries(metrics)) {
    Object.defineProperty(el, key, {
      configurable: true,
      writable: true,
      value,
    });
  }
}

function Harness({ initialMessages }: { initialMessages: UIMessage[] }) {
  const [messages, setMessages] = useState(initialMessages);
  const chat = makeController(messages, (text) => {
    setMessages((prev) => [
      ...prev,
      makeMessage(`u-${prev.length}`, "user", text),
    ]);
  });
  return <ChatPanel chat={chat} />;
}

describe("ChatPanel scrolling", () => {
  it("stays put when the user sends a message while scrolled up and skips to the end on button click", () => {
    const { container } = render(
      <Harness
        initialMessages={[
          makeMessage("m1", "user", "First question"),
          makeMessage("m2", "assistant", "First answer"),
        ]}
      />,
    );

    const scroller = container.querySelector<HTMLElement>(
      ".overflow-y-auto.h-full",
    );
    expect(scroller).not.toBeNull();
    if (!scroller) return;

    // User scrolls well up into the transcript.
    setMetrics(scroller, {
      scrollHeight: 1200,
      clientHeight: 300,
      scrollTop: 100,
    });
    fireEvent.scroll(scroller);

    expect(screen.getByRole("button", { name: "Skip to end" })).toBeTruthy();

    // Sending a new message while scrolled up must not yank the scroll position.
    const composer = screen.getByPlaceholderText("Message…");
    fireEvent.change(composer, { target: { value: "Follow-up" } });
    setMetrics(scroller, {
      scrollHeight: 1500,
      clientHeight: 300,
      scrollTop: 100,
    });
    fireEvent.keyDown(composer, { key: "Enter" });

    expect(screen.getByText("Follow-up")).toBeTruthy();
    expect(scroller.scrollTop).toBe(100);

    // Clicking "Skip to end" jumps to the end and dismisses the button.
    fireEvent.click(screen.getByRole("button", { name: "Skip to end" }));
    expect(scroller.scrollTop).toBe(1500);
    expect(screen.queryByRole("button", { name: "Skip to end" })).toBeNull();
  });

  it("reveals the skip button when scrolled up slightly and a new message arrives", () => {
    const initial = [makeMessage("m1", "user", "Hi")];
    const { container, rerender } = render(
      <ChatPanel chat={makeController(initial, vi.fn())} />,
    );

    const scroller = container.querySelector<HTMLElement>(
      ".overflow-y-auto.h-full",
    );
    expect(scroller).not.toBeNull();
    if (!scroller) return;

    // 80px from bottom: scrolled up past pin threshold (40px), not yet "a bunch" (160px).
    setMetrics(scroller, {
      scrollHeight: 1000,
      clientHeight: 300,
      scrollTop: 620,
    });
    fireEvent.scroll(scroller);
    expect(screen.queryByRole("button", { name: "Skip to end" })).toBeNull();

    // New reply arrives while the user is scrolled up slightly.
    setMetrics(scroller, {
      scrollHeight: 1060,
      clientHeight: 300,
      scrollTop: 620,
    });
    rerender(
      <ChatPanel
        chat={makeController(
          [...initial, makeMessage("m2", "assistant", "Hello back")],
          vi.fn(),
        )}
      />,
    );

    expect(scroller.scrollTop).toBe(620);
    expect(screen.getByRole("button", { name: "Skip to end" })).toBeTruthy();
  });
});
