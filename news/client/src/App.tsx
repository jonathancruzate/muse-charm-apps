// News (slug: news): the day's top headlines as a glanceable
// edition, with Continue with Muse in-Space chat (contract v3).
//
// App bar sparkle opens the chat pane; the composer exists only
// inside that pane, never on the Space at rest. Per-story chips
// (Discuss this story, Why it matters) send into the pane through
// sendMessage with intent embedded-chat and the origin binding,
// and Muse answers in the pane. Presence shows only while Muse
// is working; a working/unread badge sits on the sparkle.
//
// Breakpoints: Charm (480 and under on the Charm target), Compact
// (<600), Medium (600-839), Expanded (840-1199, chat in right
// pane), Large (1200-1599), Extra-large (>=1600). Widths evaluate
// on the layout viewport, which is the DeX-compensated width the
// host reports.

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { spaceTarget } from "./spaceTarget";
import {
  Sparkles,
  RefreshCw,
  Newspaper,
  X,
  Send,
  ChevronDown,
} from "lucide-react";

type Story = ApiResponse<typeof api, "listStories">["stories"][number];
type Message = ApiResponse<typeof api, "listMessages">["messages"][number];

const FIRST_ROWS = 5;

function useViewport() {
  const [size, setSize] = useState(() => ({
    w: typeof window === "undefined" ? 390 : window.innerWidth,
    h: typeof window === "undefined" ? 844 : window.innerHeight,
  }));
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return size;
}

function relativeTime(iso: string, now: number): string {
  const diffMs = Math.max(0, now - new Date(iso).getTime());
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function asOfLabel(iso: string): string {
  const date = new Date(iso);
  const time = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  const today = new Date();
  const sameDay =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();
  if (sameDay) return `As of ${time}`;
  const day = date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  return `As of ${day}, ${time}`;
}

// Icons from lucide-react.
function SparklesIcon({ size = 24 }: { size?: number }) {
  return <Sparkles size={size} aria-hidden />;
}
function RefreshIcon({ size = 24 }: { size?: number }) {
  return <RefreshCw size={size} aria-hidden />;
}
function NewspaperIcon({ size = 24 }: { size?: number }) {
  return <Newspaper size={size} aria-hidden />;
}
function XIcon({ size = 24 }: { size?: number }) {
  return <X size={size} aria-hidden />;
}
function SendIcon({ size = 22 }: { size?: number }) {
  return <Send size={size} aria-hidden />;
}
function ChevronDownIcon({ size = 24 }: { size?: number }) {
  return <ChevronDown size={size} aria-hidden />;
}

export function App() {
  const { w, h } = useViewport();
  const isCharm = spaceTarget === "charm" || (w <= 480 && h <= 560);
  const expanded = !isCharm && w >= 840;
  const [now, setNow] = useState(() => Date.now());
  const [openStoryId, setOpenStoryId] = useState<number | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [seenMuseCount, setSeenMuseCount] = useState<number | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const storiesQuery = useQuery({
    queryKey: ["stories"],
    queryFn: () => api.listStories({}),
    refetchInterval: 60_000,
  });
  const stories = useMemo(
    () => storiesQuery.data?.stories ?? [],
    [storiesQuery.data],
  );
  const asOf = storiesQuery.data?.asOf ?? null;

  const messagesQuery = useQuery({
    queryKey: ["messages"],
    queryFn: () => api.listMessages({}),
    refetchInterval: chatOpen ? 3000 : 8000,
  });
  const messages = messagesQuery.data?.messages ?? [];
  const museCount = messages.filter((m) => m.role === "muse").length;
  const unread =
    seenMuseCount == null ? 0 : Math.max(0, museCount - seenMuseCount);

  const requestsQuery = useQuery({
    queryKey: ["agentRequests"],
    queryFn: () => api.listAgentRequests({ includeHandled: false }),
    refetchInterval: chatOpen ? 3000 : 8000,
  });
  const working = (requestsQuery.data?.requests ?? []).some(
    (r) => r.intent === "embedded-chat",
  );

  useEffect(() => {
    if (seenMuseCount == null && messagesQuery.data) {
      setSeenMuseCount(museCount);
    }
  }, [seenMuseCount, messagesQuery.data, museCount]);

  const openChat = () => {
    setChatOpen(true);
    setSeenMuseCount(museCount);
  };
  const closeChat = () => {
    setChatOpen(false);
    setSeenMuseCount(museCount);
  };

  const send = useMutation({
    mutationFn: async (args: {
      text: string;
      story?: Story;
    }) =>
      api.sendMessage({
        text: args.text,
        intent: "embedded-chat",
        ...(args.story
          ? {
              originItemKey: args.story.itemKey,
              originContext: {
                headline: args.story.headline,
                source: args.story.source,
                section: args.story.section,
                summary: args.story.summary,
                url: args.story.url,
                publishedAt: args.story.publishedAt,
              },
            }
          : {}),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["messages"] });
      void queryClient.invalidateQueries({ queryKey: ["agentRequests"] });
    },
  });

  const chip = (story: Story, kind: "discuss" | "why") => {
    const text =
      kind === "discuss"
        ? `Discuss this story with me: "${story.headline}" (${story.source}). ${story.summary} Give me the fuller picture and what to watch next.`
        : `Why does this story matter? "${story.headline}" (${story.source}). ${story.summary} Explain the stakes and who it affects.`;
    setOpenStoryId(null);
    openChat();
    send.mutate({ text, story });
  };

  const openStory = stories.find((s) => s.id === openStoryId) ?? null;
  const badge = working ? "working" : unread > 0 ? String(unread) : null;

  const edition = (
    <Edition
      stories={stories}
      asOf={asOf}
      now={now}
      isCharm={isCharm}
      loading={storiesQuery.isPending}
      error={storiesQuery.isError}
      onRetry={() => void storiesQuery.refetch()}
      onOpen={setOpenStoryId}
      onChip={chip}
    />
  );

  const chatPane = chatOpen ? (
    <ChatPane
      messages={messages}
      working={working}
      isCharm={isCharm}
      expanded={expanded}
      sending={send.isPending}
      sendError={
        send.isError
          ? send.error instanceof Error
            ? send.error.message
            : "That message did not send."
          : null
      }
      onClose={closeChat}
      onSend={(text) => send.mutate({ text })}
    />
  ) : null;

  if (isCharm) {
    return (
      <div
        style={{
          background: "var(--bg)",
          color: "var(--text)",
          height: "100dvh",
          display: "flex",
          flexDirection: "column",
          position: "relative",
          userSelect: "none",
          WebkitUserSelect: "none",
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div style={{ position: "absolute", top: 48, right: 48, zIndex: 20 }}>
          <SparkleButton badge={badge} size={64} iconSize={30} onClick={openChat} />
        </div>
        <main
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            padding: "48px 48px 14px",
          }}
        >
          {edition}
        </main>
        <RefreshBar isCharm asOf={asOf} />
        {openStory && (
          <StorySheet
            story={openStory}
            now={now}
            isCharm
            onClose={() => setOpenStoryId(null)}
            onChip={chip}
          />
        )}
        {chatPane}
      </div>
    );
  }

  const maxWidth = w >= 1600 ? 1280 : w >= 1200 ? 1100 : w >= 840 ? 960 : 720;
  const columns = w >= 1200 ? 2 : 1;

  return (
    <div
      className="min-h-screen"
      style={{ background: "var(--bg)", color: "var(--text)" }}
    >
      <header
        className="sticky top-0 z-30 pt-safe"
        style={{
          background: "var(--bg)",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div
          style={{
            maxWidth,
            margin: "0 auto",
            padding: "10px 16px",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.2 }}>
              Top headlines
            </h1>
            {asOf && (
              <p style={{ fontSize: 13, color: "var(--dim)" }}>
                {asOfLabel(asOf)}
              </p>
            )}
          </div>
          <RefreshButton asOf={asOf} />
          <SparkleButton badge={badge} size={44} iconSize={24} onClick={openChat} />
        </div>
      </header>

      <div
        style={{
          maxWidth,
          margin: "0 auto",
          display: "flex",
          alignItems: "flex-start",
          gap: 24,
          padding: "16px 16px 48px",
        }}
      >
        <main style={{ flex: 1, minWidth: 0 }}>
          <Edition
            stories={stories}
            asOf={asOf}
            now={now}
            isCharm={false}
            columns={columns}
            loading={storiesQuery.isPending}
            error={storiesQuery.isError}
            onRetry={() => void storiesQuery.refetch()}
            onOpen={setOpenStoryId}
            onChip={chip}
          />
        </main>
        {expanded && chatPane}
      </div>

      {!expanded && chatPane}
      {openStory && (
        <StorySheet
          story={openStory}
          now={now}
          isCharm={false}
          onClose={() => setOpenStoryId(null)}
          onChip={chip}
        />
      )}
    </div>
  );
}

function SparkleButton({
  badge,
  size,
  iconSize,
  onClick,
}: {
  badge: string | null;
  size: number;
  iconSize: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="pressable"
      onClick={onClick}
      aria-label={
        badge === "working"
          ? "Ask News, Muse is working"
          : badge
            ? `Ask News, ${badge} unread`
            : "Ask News"
      }
      title="Ask News"
      style={{
        position: "relative",
        display: "grid",
        placeItems: "center",
        width: size,
        height: size,
        borderRadius: 999,
        background: "var(--surface-dim)",
        color: "var(--primary)",
        flexShrink: 0,
      }}
    >
      <SparklesIcon size={iconSize} />
      {badge && (
        <span
          aria-hidden
          style={{
            position: "absolute",
            top: 2,
            right: 2,
            minWidth: badge === "working" ? 12 : 20,
            height: badge === "working" ? 12 : 20,
            padding: badge === "working" ? 0 : "0 5px",
            borderRadius: 999,
            background: "var(--primary)",
            color: "var(--primary-text)",
            fontSize: 12,
            fontWeight: 700,
            display: "grid",
            placeItems: "center",
          }}
        >
          {badge === "working" ? "" : badge}
        </span>
      )}
    </button>
  );
}

function useRefresh(asOf: string | null) {
  const [sent, setSent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    setSent(false);
  }, [asOf]);
  const refresh = useMutation({
    mutationFn: async () => api.refreshNews({}),
    onSuccess: () => {
      setSent(true);
      setNotice(null);
    },
    onError: (e) =>
      setNotice(e instanceof Error ? e.message : "That refresh did not send."),
  });
  return { sent, notice, refresh };
}

function RefreshButton({ asOf }: { asOf: string | null }) {
  const { sent, notice, refresh } = useRefresh(asOf);
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
      {notice && (
        <span role="alert" style={{ fontSize: 13, color: "var(--danger)" }}>
          {notice}
        </span>
      )}
      {sent && (
        <span style={{ fontSize: 13, color: "var(--dim)" }}>
          Refreshing headlines
        </span>
      )}
      <button
        type="button"
        className="pressable"
        onClick={() => refresh.mutate()}
        disabled={sent || refresh.isPending}
        aria-label="Refresh headlines"
        title="Refresh headlines"
        style={{
          display: "grid",
          placeItems: "center",
          width: 44,
          height: 44,
          borderRadius: 999,
          background: "var(--surface-dim)",
          color: "var(--text)",
          opacity: refresh.isPending ? 0.6 : 1,
        }}
      >
        <RefreshIcon size={22} />
      </button>
    </span>
  );
}

function RefreshBar({
  isCharm,
  asOf,
}: {
  isCharm: boolean;
  asOf: string | null;
}) {
  const { sent, notice, refresh } = useRefresh(asOf);
  if (!isCharm) return null;
  return (
    <div
      style={{
        flexShrink: 0,
        paddingLeft: 48,
        paddingRight: 48,
        paddingBottom: "max(40px, env(safe-area-inset-bottom))",
      }}
    >
      {notice && (
        <p
          role="alert"
          style={{
            marginBottom: 12,
            fontSize: 22,
            color: "var(--danger)",
            textAlign: "center",
          }}
        >
          {notice}
        </p>
      )}
      <button
        type="button"
        className="pressable"
        onClick={() => refresh.mutate()}
        disabled={sent || refresh.isPending}
        aria-label={sent ? "Pingwina is on it" : "Ask Muse to refresh the headlines"}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          width: "min(384px, 100%)",
          margin: "0 auto",
          height: 96,
          borderRadius: 999,
          background: "var(--primary)",
          color: "var(--primary-text)",
          fontSize: 31,
          fontWeight: 600,
          opacity: refresh.isPending ? 0.6 : 1,
        }}
      >
        <SparklesIcon size={32} />
        {sent ? "Pingwina's on it" : refresh.isPending ? "Sending…" : "Ask Muse to refresh"}
      </button>
    </div>
  );
}

function Edition({
  stories,
  asOf,
  now,
  isCharm,
  columns = 1,
  loading,
  error,
  onRetry,
  onOpen,
  onChip,
}: {
  stories: Story[];
  asOf: string | null;
  now: number;
  isCharm: boolean;
  columns?: number;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onOpen: (id: number) => void;
  onChip: (story: Story, kind: "discuss" | "why") => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const headFont = isCharm ? 25 : 26;
  const rowFont = isCharm ? 27 : 17;
  const metaFont = isCharm ? 22 : 13;
  const gap = isCharm ? 14 : 12;

  if (loading) {
    return (
      <p style={{ fontSize: isCharm ? 24 : 15, color: "var(--dim)" }}>
        Loading headlines…
      </p>
    );
  }
  if (error) {
    return (
      <div>
        <p style={{ fontSize: isCharm ? 27 : 17, fontWeight: 600 }}>
          The news could not load.
        </p>
        <button
          type="button"
          className="pressable"
          onClick={onRetry}
          style={{
            marginTop: 16,
            height: isCharm ? 96 : 48,
            padding: "0 28px",
            borderRadius: 999,
            background: "var(--primary)",
            color: "var(--primary-text)",
            fontSize: isCharm ? 31 : 16,
            fontWeight: 600,
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  if (stories.length === 0) {
    return (
      <div style={{ textAlign: "center", paddingTop: isCharm ? 40 : 48 }}>
        <span
          aria-hidden
          style={{
            display: "grid",
            placeItems: "center",
            width: isCharm ? 120 : 72,
            height: isCharm ? 120 : 72,
            margin: "0 auto",
            borderRadius: isCharm ? 36 : 24,
            background: "var(--surface)",
            color: "var(--icon)",
          }}
        >
          <NewspaperIcon size={isCharm ? 64 : 36} />
        </span>
        <p style={{ marginTop: 20, fontSize: isCharm ? 30 : 20, fontWeight: 600 }}>
          No headlines yet
        </p>
        <p
          style={{
            marginTop: 8,
            fontSize: isCharm ? 24 : 15,
            lineHeight: 1.4,
            color: "var(--dim)",
          }}
        >
          Tap Refresh and the latest top stories will appear here.
        </p>
      </div>
    );
  }

  const [topStory, ...rest] = stories;
  if (!topStory) return null;
  // Charm (480px stage): only the top story and the first row fit
  // inside the safe area above the refresh shelf, so the rest of the
  // edition is left out rather than rendered below the safe area.
  const visibleRows = expanded
    ? rest
    : rest.slice(0, isCharm ? 1 : FIRST_ROWS);
  const moreCount = rest.length - FIRST_ROWS;

  return (
    <div>
      <article
        style={{
          padding: isCharm ? "14px 18px 12px" : "20px 22px",
          borderRadius: isCharm ? 28 : 24,
          background: "var(--surface)",
        }}
      >
        <button
          type="button"
          className="row-pressable"
          onClick={() => onOpen(topStory.id)}
          aria-label={`Top story: ${topStory.headline}`}
          style={{
            display: "block",
            width: "100%",
            textAlign: "left",
            color: "var(--text)",
            borderRadius: 16,
          }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 10, paddingRight: isCharm ? 76 : 0 }}>
            <span style={{ color: "var(--icon)", display: "grid" }}>
              <NewspaperIcon size={isCharm ? 30 : 20} />
            </span>
            <span style={{ fontSize: metaFont, fontWeight: 600, color: "var(--dim)" }}>
              Top story
              {topStory.section ? ` · ${topStory.section}` : ""}
            </span>
          </span>
          <span
            className={isCharm ? "line-clamp-2" : "line-clamp-3"}
            style={{
              marginTop: isCharm ? 8 : 12,
              fontSize: headFont,
              fontWeight: 700,
              lineHeight: 1.3,
            }}
          >
            {topStory.headline}
          </span>
          {!isCharm && (
            <span
              className="line-clamp-3"
              style={{
                marginTop: 10,
                fontSize: 15,
                lineHeight: 1.5,
                color: "var(--dim)",
              }}
            >
              {topStory.summary}
            </span>
          )}
          <span
            style={{
              display: "block",
              marginTop: isCharm ? 6 : 10,
              fontSize: metaFont,
              color: "var(--dim)",
            }}
          >
            {topStory.source} · {relativeTime(topStory.publishedAt, now)}
          </span>
        </button>
        {!isCharm && <StoryChips story={topStory} isCharm={isCharm} onChip={onChip} />}
      </article>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: columns > 1 ? "1fr 1fr" : "1fr",
          gap,
          marginTop: gap,
        }}
      >
        {visibleRows.map((story) => (
          <button
            key={story.id}
            type="button"
            className="row-pressable"
            onClick={() => onOpen(story.id)}
            aria-label={`Story: ${story.headline}`}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              width: "100%",
              minHeight: isCharm ? 80 : 72,
              padding: isCharm ? "10px 16px" : "14px 18px",
              borderRadius: isCharm ? 28 : 20,
              background: "var(--surface)",
              color: "var(--text)",
              textAlign: "left",
            }}
          >
            <span
              aria-hidden
              style={{
                display: "grid",
                placeItems: "center",
                flexShrink: 0,
                width: isCharm ? 48 : 44,
                height: isCharm ? 48 : 44,
                borderRadius: 999,
                background: "var(--surface-dim)",
                color: "var(--icon)",
              }}
            >
              <NewspaperIcon size={isCharm ? 24 : 22} />
            </span>
            <span style={{ minWidth: 0 }}>
              <span
                className={isCharm ? "line-clamp-2" : "line-clamp-3"}
                style={{
                  fontSize: isCharm ? 22 : rowFont,
                  fontWeight: 600,
                  lineHeight: 1.3,
                }}
              >
                {story.headline}
              </span>
              <span
                style={{
                  display: "block",
                  marginTop: isCharm ? 2 : 4,
                  fontSize: isCharm ? 20 : metaFont,
                  lineHeight: 1.35,
                  color: "var(--dim)",
                  ...(isCharm
                    ? {
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }
                    : {}),
                }}
              >
                {story.source}
                {!isCharm && story.section ? ` · ${story.section}` : ""} ·{" "}
                {relativeTime(story.publishedAt, now)}
              </span>
            </span>
          </button>
        ))}
      </div>

      {!isCharm && !expanded && moreCount > 0 && (
        <button
          type="button"
          className="pressable"
          onClick={() => setExpanded(true)}
          aria-label="See all headlines"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            width: isCharm ? "min(384px, 100%)" : "100%",
            margin: `${gap}px auto 0`,
            height: isCharm ? 96 : 52,
            borderRadius: 999,
            background: "var(--close)",
            color: "var(--close-text)",
            fontSize: isCharm ? 31 : 16,
            fontWeight: 600,
          }}
        >
          <ChevronDownIcon size={isCharm ? 32 : 20} />
          See all headlines
        </button>
      )}

      {asOf && !isCharm && (
        <p
          style={{
            marginTop: gap,
            fontSize: metaFont,
            color: "var(--dim)",
            textAlign: "center",
          }}
        >
          {asOfLabel(asOf)}
        </p>
      )}
    </div>
  );
}

function StoryChips({
  story,
  isCharm,
  onChip,
}: {
  story: Story;
  isCharm: boolean;
  onChip: (story: Story, kind: "discuss" | "why") => void;
}) {
  const chipStyle: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    minHeight: isCharm ? 72 : 40,
    padding: isCharm ? "0 26px" : "0 16px",
    borderRadius: 999,
    background: "var(--surface-dim)",
    color: "var(--text)",
    fontSize: isCharm ? 24 : 14,
    fontWeight: 600,
    border: "1px solid var(--border)",
  };
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: isCharm ? 14 : 8,
        marginTop: isCharm ? 18 : 14,
      }}
    >
      <button
        type="button"
        className="pressable"
        style={chipStyle}
        aria-label={`Discuss this story: ${story.headline}`}
        onClick={() => onChip(story, "discuss")}
      >
        <SparklesIcon size={isCharm ? 26 : 16} />
        Discuss this story
      </button>
      <button
        type="button"
        className="pressable"
        style={chipStyle}
        aria-label={`Why it matters: ${story.headline}`}
        onClick={() => onChip(story, "why")}
      >
        Why it matters
      </button>
    </div>
  );
}

function StorySheet({
  story,
  now,
  isCharm,
  onClose,
  onChip,
}: {
  story: Story;
  now: number;
  isCharm: boolean;
  onClose: () => void;
  onChip: (story: Story, kind: "discuss" | "why") => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Story: ${story.headline}`}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        background: "var(--bg)",
        color: "var(--text)",
        overflowY: "auto",
      }}
    >
      <div
        style={{
          maxWidth: isCharm ? undefined : 720,
          margin: "0 auto",
          padding: isCharm ? "72px 48px 40px" : "24px 20px 40px",
        }}
        className={isCharm ? undefined : "pt-safe"}
      >
        {story.section && (
          <p
            style={{
              fontSize: isCharm ? 22 : 13,
              fontWeight: 600,
              color: "var(--dim)",
            }}
          >
            {story.section}
          </p>
        )}
        <h2
          style={{
            marginTop: story.section ? 8 : 0,
            fontSize: isCharm ? 30 : 28,
            fontWeight: 700,
            lineHeight: 1.3,
          }}
        >
          {story.headline}
        </h2>
        <p
          style={{
            marginTop: 12,
            fontSize: isCharm ? 22 : 14,
            color: "var(--dim)",
          }}
        >
          {story.source} · {relativeTime(story.publishedAt, now)} ·{" "}
          {new Date(story.publishedAt).toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })}
        </p>
        <p
          style={{
            marginTop: 20,
            fontSize: isCharm ? 27 : 17,
            lineHeight: 1.5,
          }}
        >
          {story.summary}
        </p>
        {story.note && (
          <p
            style={{
              marginTop: 16,
              fontSize: isCharm ? 24 : 15,
              lineHeight: 1.5,
              color: "var(--dim)",
            }}
          >
            {story.note}
          </p>
        )}
        {story.url && (
          <p style={{ marginTop: 20 }}>
            <a
              href={story.url}
              target="_blank"
              rel="noreferrer"
              style={{
                fontSize: isCharm ? 24 : 15,
                fontWeight: 600,
                color: "var(--primary)",
                display: "inline-block",
                padding: "8px 0",
              }}
            >
              Read at {story.source}
            </a>
          </p>
        )}
        <StoryChips story={story} isCharm={isCharm} onChip={onChip} />
        <button
          type="button"
          className="pressable"
          onClick={onClose}
          aria-label="Close this story"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            width: isCharm ? "min(384px, 100%)" : "100%",
            margin: `${isCharm ? 28 : 24}px auto 0`,
            height: isCharm ? 96 : 52,
            borderRadius: 999,
            background: "var(--close)",
            color: "var(--close-text)",
            fontSize: isCharm ? 31 : 16,
            fontWeight: 600,
          }}
        >
          <XIcon size={isCharm ? 32 : 20} />
          Close
        </button>
      </div>
    </div>
  );
}

function ChatPane({
  messages,
  working,
  isCharm,
  expanded,
  sending,
  sendError,
  onClose,
  onSend,
}: {
  messages: Message[];
  working: boolean;
  isCharm: boolean;
  expanded: boolean;
  sending: boolean;
  sendError: string | null;
  onClose: () => void;
  onSend: (text: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, working]);

  const submit = () => {
    const text = draft.trim();
    if (!text) {
      setDraftError("Write a message first.");
      return;
    }
    setDraftError(null);
    setDraft("");
    onSend(text);
  };

  const font = isCharm ? 24 : 15;
  const inner = (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
        background: "var(--surface)",
        color: "var(--text)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: isCharm ? "64px 48px 12px" : "14px 16px 10px",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <span style={{ color: "var(--primary)", display: "grid" }}>
          <SparklesIcon size={isCharm ? 30 : 22} />
        </span>
        <h2
          style={{
            flex: 1,
            fontSize: isCharm ? 27 : 17,
            fontWeight: 700,
          }}
        >
          Ask News
        </h2>
        <button
          type="button"
          className="pressable"
          onClick={onClose}
          aria-label="Close chat"
          style={{
            display: "grid",
            placeItems: "center",
            width: isCharm ? 64 : 40,
            height: isCharm ? 64 : 40,
            borderRadius: 999,
            background: "var(--surface-dim)",
            color: "var(--text)",
          }}
        >
          <XIcon size={isCharm ? 30 : 20} />
        </button>
      </div>

      <div
        ref={scrollRef}
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          padding: isCharm ? "16px 48px" : "16px",
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        {messages.length === 0 && !working && (
          <p style={{ fontSize: font, lineHeight: 1.5, color: "var(--dim)" }}>
            Ask about a headline, or tap Discuss this story on any story
            and Muse answers here.
          </p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            style={{
              alignSelf: m.role === "user" ? "flex-end" : "flex-start",
              maxWidth: "88%",
              padding: isCharm ? "16px 20px" : "10px 14px",
              borderRadius: 20,
              background:
                m.role === "user"
                  ? "var(--primary)"
                  : "var(--surface-dim)",
              color:
                m.role === "user"
                  ? "var(--primary-text)"
                  : "var(--text)",
              fontSize: font,
              lineHeight: 1.45,
              whiteSpace: "pre-wrap",
              overflowWrap: "anywhere",
            }}
          >
            {m.text}
          </div>
        ))}
        {working && (
          <div
            role="status"
            aria-label="Muse is working"
            style={{
              alignSelf: "flex-start",
              display: "flex",
              gap: 6,
              padding: isCharm ? "18px 22px" : "12px 16px",
              borderRadius: 20,
              background: "var(--surface-dim)",
            }}
          >
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="presence-dot"
                aria-hidden
                style={{
                  width: isCharm ? 12 : 8,
                  height: isCharm ? 12 : 8,
                  borderRadius: 999,
                  background: "var(--primary)",
                  animationDelay: `${i * 0.18}s`,
                }}
              />
            ))}
          </div>
        )}
      </div>

      <div
        style={{
          padding: isCharm
            ? "12px 48px max(40px, env(safe-area-inset-bottom))"
            : "10px 12px max(12px, env(safe-area-inset-bottom))",
          borderTop: "1px solid var(--border)",
        }}
      >
        {(draftError || sendError) && (
          <p
            role="alert"
            style={{
              marginBottom: 8,
              fontSize: isCharm ? 22 : 13,
              color: "var(--danger)",
            }}
          >
            {draftError ?? sendError}
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          style={{ display: "flex", gap: 10, alignItems: "flex-end" }}
        >
          <label htmlFor="news-chat-composer" className="sr-only">
            Message in News
          </label>
          <textarea
            id="news-chat-composer"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="Message in News"
            rows={isCharm ? 2 : 1}
            maxLength={4000}
            style={{
              flex: 1,
              minWidth: 0,
              resize: "none",
              borderRadius: 24,
              border: "1px solid var(--border)",
              background: "var(--surface-dim)",
              color: "var(--text)",
              padding: isCharm ? "18px 22px" : "12px 16px",
              fontSize: font,
              lineHeight: 1.4,
              fontFamily: "inherit",
            }}
          />
          <button
            type="submit"
            className="pressable"
            disabled={sending}
            aria-label="Send message"
            style={{
              display: "grid",
              placeItems: "center",
              width: isCharm ? 84 : 48,
              height: isCharm ? 84 : 48,
              borderRadius: 999,
              background: "var(--primary)",
              color: "var(--primary-text)",
              flexShrink: 0,
              opacity: sending ? 0.6 : 1,
            }}
          >
            <SendIcon size={isCharm ? 34 : 22} />
          </button>
        </form>
      </div>
    </div>
  );

  if (expanded) {
    return (
      <aside
        aria-label="Ask News chat"
        style={{
          width: 380,
          flexShrink: 0,
          position: "sticky",
          top: 76,
          height: "calc(100dvh - 100px)",
          borderRadius: 24,
          overflow: "hidden",
          border: "1px solid var(--border)",
        }}
      >
        {inner}
      </aside>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ask News chat"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
      }}
    >
      <button
        type="button"
        aria-label="Close chat"
        onClick={onClose}
        style={{
          position: "absolute",
          inset: 0,
          background: isCharm ? "var(--bg)" : "rgba(0,0,0,0.35)",
        }}
      />
      <div
        style={{
          position: "relative",
          height: isCharm ? "100%" : "92dvh",
          maxWidth: isCharm ? undefined : 640,
          width: "100%",
          margin: "0 auto",
          borderRadius: isCharm ? 0 : "28px 28px 0 0",
          overflow: "hidden",
        }}
      >
        {inner}
      </div>
    </div>
  );
}
