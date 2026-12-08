// Email (Charm App): a unified cross-mailbox inbox at Charm scale.
//
// Three views: the glance (unread hero numeral, the top two rows of
// the unified list, one pale View all pill), the full list (one row
// per email thread: Gmail and Outlook conversations grouped, the same
// conversation across both mailboxes merged into one row, latest
// message as the preview, a count pill when a thread holds more than
// one message, newest first, one quiet totals line), and the read
// view (large type: the thread's messages latest first, each with
// sender, subject, and excerpt, plus any staged draft, Close). The
// read view carries the Continue with Muse button: it records a
// durable handoff through createAgentRequest and confirms in place
// with "Muse's on it". Fully self-contained: all data comes from the
// app's own actions, nothing external opens.

import { useEffect, useMemo, useRef, useState } from "react";
import {
useMutation,
useQuery,
useQueryClient,
} from "@tanstack/react-query";
import {
  Check,
  ChevronLeft,
  Mail,
  Paperclip,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { api, type ApiResponse } from "./api";

type Inbox = ApiResponse<typeof api, "getInbox">;
type Thread = Inbox["threads"][number];

type View = { kind: "glance" } | { kind: "list" } | { kind: "read"; threadId: number };

const TOP_PAD = "max(48px, env(safe-area-inset-top))";
const SIDE_PAD = 24;

export function App() {
  const [view, setView] = useState<View>({ kind: "glance" });
  const queryClient = useQueryClient();
  const refreshStarted = useRef(false);

  // Standard Charm gesture setup: block the long-press context
  // menu so long-press (~650ms) and double-tap stay reliable.
  useEffect(() => {
    const block = (e: Event) => e.preventDefault();
    document.addEventListener("contextmenu", block);
    return () => document.removeEventListener("contextmenu", block);
  }, []);

  const inboxQuery = useQuery({
    queryKey: ["inbox"],
    queryFn: () => api.getInbox({}),
  });
  const inbox = inboxQuery.data;
  const threads = useMemo(() => inbox?.threads ?? [], [inbox]);

  const refresh = useMutation({
    mutationFn: async () => api.refreshEmail({}),
    onSettled: () => {
      window.setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ["inbox"] });
      }, 4000);
      window.setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ["inbox"] });
      }, 15000);
      window.setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ["inbox"] });
      }, 45000);
    },
  });

  // First open with an empty store: kick off the mailbox refresh once
  // so the list populates from the live sources.
  useEffect(() => {
    if (
      !refreshStarted.current &&
      inboxQuery.isSuccess &&
      threads.length === 0 &&
      !inbox?.lastRefreshAt
    ) {
      refreshStarted.current = true;
      refresh.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inboxQuery.isSuccess, threads.length, inbox?.lastRefreshAt]);

  if (view.kind === "read") {
    const thread = threads.find((t) => t.id === view.threadId);
    if (thread) {
      return (
        <ReadView
          key={thread.id}
          thread={thread}
          onClose={() => setView({ kind: "list" })}
        />
      );
    }
  }

  if (view.kind === "list") {
    return (
      <ListView
        inbox={inbox}
        loading={inboxQuery.isPending}
        error={inboxQuery.isError}
        refreshing={refresh.isPending}
        onRetry={() => void inboxQuery.refetch()}
        onRefresh={() => refresh.mutate()}
        onBack={() => setView({ kind: "glance" })}
        onOpen={(id) => setView({ kind: "read", threadId: id })}
      />
    );
  }

  return (
    <GlanceView
      inbox={inbox}
      loading={inboxQuery.isPending}
      error={inboxQuery.isError}
      refreshing={refresh.isPending}
      onRetry={() => void inboxQuery.refetch()}
      onRefresh={() => refresh.mutate()}
      onViewAll={() => setView({ kind: "list" })}
      onOpen={(id) => setView({ kind: "read", threadId: id })}
    />
  );
}

function MailboxBadge({ mailbox }: { mailbox: Thread["mailbox"] }) {
  return (
    <span
      style={{
        flexShrink: 0,
        padding: "3px 12px",
        borderRadius: 999,
        background: "rgba(0,0,0,0.28)",
        fontSize: 22,
        fontWeight: 600,
        color: "var(--text)",
      }}
    >
      {mailbox === "gmail" ? "Gmail" : "Outlook"}
    </span>
  );
}

function ThreadRow({
  thread,
  onOpen,
}: {
  thread: Thread;
  onOpen: (id: number) => void;
}) {
  return (
    <button
      type="button"
      className="pressable"
      onClick={() => onOpen(thread.id)}
      aria-label={`Open email from ${thread.senderName}: ${thread.subject}`}
      style={{
        display: "block",
        width: "100%",
        minHeight: 112,
        padding: "16px 20px",
        borderRadius: 28,
        background: "var(--surface)",
        color: "var(--text)",
        textAlign: "left",
      }}
    >
      <span
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 12,
        }}
      >
        {thread.unread && (
          <span
            aria-hidden
            style={{
              flexShrink: 0,
              width: 12,
              height: 12,
              borderRadius: 999,
              background: "var(--accent)",
              alignSelf: "center",
            }}
          />
        )}
        <span
          className="line-clamp-1"
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: 27,
            fontWeight: 600,
            lineHeight: 1.3,
          }}
        >
          {thread.senderName}
        </span>
        <span
          style={{
            flexShrink: 0,
            fontSize: 22,
            color: "var(--dim)",
          }}
        >
          {thread.timeLabel}
        </span>
      </span>
      <span
        className="line-clamp-1"
        style={{
          display: "block",
          marginTop: 4,
          fontSize: 24,
          lineHeight: 1.35,
          color: "var(--text)",
        }}
      >
        {thread.subject}
      </span>
      <span
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 12,
          marginTop: 4,
        }}
      >
        <span
          className="line-clamp-2"
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: 22,
            lineHeight: 1.4,
            color: "var(--dim)",
          }}
        >
          {thread.preview}
        </span>
        {thread.messageCount > 1 && (
          <span
            style={{
              flexShrink: 0,
              padding: "3px 12px",
              borderRadius: 999,
              background: "rgba(0,0,0,0.28)",
              fontSize: 22,
              fontWeight: 600,
              color: "var(--text)",
            }}
            aria-label={`${thread.messageCount} messages in this thread`}
          >
            {thread.messageCount} messages
          </span>
        )}
        <MailboxBadge mailbox={thread.mailbox} />
      </span>
      {thread.hasAttachment && (
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginTop: 6,
            fontSize: 22,
            color: "var(--dim)",
          }}
        >
          <Paperclip size={20} color="var(--row-icon)" aria-hidden />
          Has attachment
        </span>
      )}
    </button>
  );
}

function EmptyState({
  refreshing,
  onRefresh,
}: {
  refreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <div
      className="flex flex-col items-center text-center"
      style={{ paddingTop: 40 }}
    >
      <span
        aria-hidden
        style={{
          display: "grid",
          placeItems: "center",
          width: 120,
          height: 120,
          borderRadius: 36,
          background: "var(--surface)",
        }}
      >
        <Mail size={64} color="var(--accent)" />
      </span>
      <p style={{ marginTop: 28, fontSize: 30, fontWeight: 600 }}>
        {refreshing ? "Checking mail…" : "No mail loaded yet"}
      </p>
      <p style={{ marginTop: 10, fontSize: 24, color: "var(--dim)" }}>
        Your newest Gmail and Outlook threads will show here.
      </p>
      {!refreshing && (
        <button
          type="button"
          className="pressable"
          onClick={onRefresh}
          style={{
            marginTop: 24,
            height: 80,
            padding: "0 36px",
            borderRadius: 999,
            background: "var(--surface)",
            color: "var(--text)",
            fontSize: 26,
            fontWeight: 600,
          }}
        >
          Check mail
        </button>
      )}
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div>
      <p style={{ fontSize: 27, fontWeight: 600 }}>Mail could not load.</p>
      <button
        type="button"
        className="pressable"
        onClick={onRetry}
        style={{
          marginTop: 20,
          height: 80,
          padding: "0 36px",
          borderRadius: 999,
          background: "var(--surface)",
          color: "var(--text)",
          fontSize: 26,
          fontWeight: 600,
        }}
      >
        Try again
      </button>
    </div>
  );
}

function GlanceView({
  inbox,
  loading,
  error,
  refreshing,
  onRetry,
  onRefresh,
  onViewAll,
  onOpen,
}: {
  inbox: Inbox | undefined;
  loading: boolean;
  error: boolean;
  refreshing: boolean;
  onRetry: () => void;
  onRefresh: () => void;
  onViewAll: () => void;
  onOpen: (id: number) => void;
}) {
  const threads = inbox?.threads ?? [];
  const top = threads.slice(0, 2);

  return (
    <div
      className="min-h-screen"
      style={{ background: "var(--bg)", color: "var(--text)" }}
    >
      <main
        style={{
          paddingTop: TOP_PAD,
          paddingLeft: SIDE_PAD,
          paddingRight: SIDE_PAD,
          paddingBottom: 170,
        }}
      >
        {loading ? (
          <p style={{ fontSize: 24, color: "var(--dim)" }}>Loading…</p>
        ) : error ? (
          <ErrorState onRetry={onRetry} />
        ) : threads.length === 0 ? (
          <EmptyState refreshing={refreshing} onRefresh={onRefresh} />
        ) : (
          <div>
            <p
              style={{ fontSize: 104, fontWeight: 700, lineHeight: 1 }}
              aria-label={`${inbox?.totals.totalUnreadLabel ?? ""} unread emails`}
            >
              {inbox?.totals.totalUnreadLabel}
            </p>
            <p style={{ marginTop: 6, fontSize: 24, color: "var(--dim)" }}>
              unread
            </p>
            <div
              className="flex flex-col"
              style={{ gap: 14, marginTop: 26 }}
            >
              {top.map((thread) => (
                <ThreadRow key={thread.id} thread={thread} onOpen={onOpen} />
              ))}
            </div>
          </div>
        )}
      </main>

      {threads.length > 0 && (
        <div
          style={{
            position: "fixed",
            left: SIDE_PAD,
            right: SIDE_PAD,
            // 34px clears the 144px corner curve for the pill's
            // bottom arcs (clip audit 2026-12-07: at 26px the arc
            // tips grazed the squircle by ~5px).
            bottom: "max(34px, env(safe-area-inset-bottom))",
          }}
        >
          <button
            type="button"
            className="pressable"
            onClick={onViewAll}
            style={{
              width: "100%",
              height: 96,
              borderRadius: 999,
              background: "var(--action)",
              color: "var(--action-text)",
              fontSize: 31,
              fontWeight: 600,
            }}
          >
            View all
          </button>
        </div>
      )}
    </div>
  );
}

function ListView({
  inbox,
  loading,
  error,
  refreshing,
  onRetry,
  onRefresh,
  onBack,
  onOpen,
}: {
  inbox: Inbox | undefined;
  loading: boolean;
  error: boolean;
  refreshing: boolean;
  onRetry: () => void;
  onRefresh: () => void;
  onBack: () => void;
  onOpen: (id: number) => void;
}) {
  const threads = inbox?.threads ?? [];
  const totals = inbox?.totals;

  return (
    <div
      className="min-h-screen"
      style={{ background: "var(--bg)", color: "var(--text)" }}
    >
      <main
        style={{
          paddingTop: TOP_PAD,
          paddingLeft: SIDE_PAD,
          paddingRight: SIDE_PAD,
          paddingBottom: 40,
        }}
      >
        <div style={{ display: "flex", gap: 12 }}>
          <button
            type="button"
            className="pressable"
            onClick={onBack}
            aria-label="Back to glance"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              height: 64,
              padding: "0 22px 0 14px",
              borderRadius: 999,
              background: "var(--surface)",
              color: "var(--text)",
              fontSize: 24,
              fontWeight: 600,
            }}
          >
            <ChevronLeft size={28} aria-hidden />
            Back
          </button>
          <button
            type="button"
            className="pressable"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label="Refresh mail"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              height: 64,
              padding: "0 22px",
              borderRadius: 999,
              background: "var(--surface)",
              color: "var(--text)",
              fontSize: 24,
              fontWeight: 600,
              opacity: refreshing ? 0.6 : 1,
            }}
          >
            <RefreshCw size={26} aria-hidden />
            {refreshing ? "Checking…" : "Refresh"}
          </button>
        </div>

        {loading ? (
          <p style={{ marginTop: 28, fontSize: 24, color: "var(--dim)" }}>
            Loading…
          </p>
        ) : error ? (
          <div style={{ marginTop: 28 }}>
            <ErrorState onRetry={onRetry} />
          </div>
        ) : threads.length === 0 ? (
          <EmptyState refreshing={refreshing} onRefresh={onRefresh} />
        ) : (
          <div>
            <div
              className="flex flex-col"
              style={{ gap: 14, marginTop: 26 }}
            >
              {threads.map((thread) => (
                <ThreadRow key={thread.id} thread={thread} onOpen={onOpen} />
              ))}
            </div>
            {totals && (
              <p
                style={{
                  marginTop: 26,
                  fontSize: 22,
                  color: "var(--dim)",
                  textAlign: "center",
                }}
              >
                Gmail {totals.gmailUnreadLabel} unread · Outlook{" "}
                {totals.outlookUnreadLabel} unread
              </p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function ReadView({
  thread,
  onClose,
}: {
  thread: Thread;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [sent, setSent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handoff = useMutation({
    mutationFn: async () =>
      api.createAgentRequest({
        threadId: thread.id,
        sender: thread.senderName,
        emailAddress: thread.senderEmail,
        subject: thread.subject,
        mailbox: thread.mailbox,
        preview:
          thread.messageCount > 1
            ? `Thread of ${thread.messageCount} messages. Latest message: ${thread.bodyExcerpt ?? thread.preview}`
            : (thread.bodyExcerpt ?? thread.preview),
        hasAttachment: thread.hasAttachment,
        ...(thread.draftText ? { draftText: thread.draftText } : {}),
        createdAt: new Date().toISOString(),
      }),
    onSuccess: () => {
      setSent(true);
      void queryClient.invalidateQueries({ queryKey: ["agent-requests"] });
    },
    onError: (e) =>
      setNotice(
        e instanceof Error ? e.message : "That did not send to Muse.",
      ),
  });

  const body = thread.bodyExcerpt ?? thread.preview;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col"
      style={{ background: "var(--bg)", color: "var(--text)", overflowY: "auto" }}
      role="dialog"
      aria-modal="true"
      aria-label={`Email from ${thread.senderName}: ${thread.subject}`}
    >
      <div
        style={{
          paddingTop: TOP_PAD,
          paddingLeft: SIDE_PAD,
          paddingRight: SIDE_PAD,
        }}
      >
        <p
          className="line-clamp-2"
          style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.3 }}
        >
          {thread.senderName}
        </p>
        <p
          className="line-clamp-1"
          style={{ marginTop: 4, fontSize: 22, color: "var(--dim)" }}
        >
          {thread.senderEmail}
        </p>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            rowGap: 8,
            marginTop: 12,
          }}
        >
          <MailboxBadge mailbox={thread.mailbox} />
          <span style={{ fontSize: 22, color: "var(--dim)" }}>
            {thread.timeLabel}
          </span>
          {thread.unread && (
            <span style={{ fontSize: 22, fontWeight: 600 }}>Unread</span>
          )}
          {thread.hasAttachment && (
            <span
              style={{
                display: "flex",
                alignItems: "center",
                flexShrink: 0,
                gap: 6,
                fontSize: 22,
                color: "var(--dim)",
                whiteSpace: "nowrap",
              }}
            >
              <Paperclip size={20} aria-hidden />
              Has attachment
            </span>
          )}
        </div>
        <h2
          style={{
            marginTop: 18,
            fontSize: 27,
            fontWeight: 600,
            lineHeight: 1.35,
          }}
        >
          {thread.subject}
        </h2>
        {thread.messages.length > 1 ? (
          <div
            className="flex flex-col"
            style={{ gap: 14, marginTop: 16 }}
            aria-label={`${thread.messages.length} messages in this thread`}
          >
            {thread.messages.map((m) => (
              <div
                key={m.id}
                style={{
                  padding: "18px 20px",
                  borderRadius: 28,
                  background: "var(--surface)",
                }}
              >
                <p
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    gap: 12,
                  }}
                >
                  <span
                    className="line-clamp-1"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      fontSize: 24,
                      fontWeight: 600,
                      lineHeight: 1.3,
                    }}
                  >
                    {m.senderName}
                  </span>
                  <span
                    style={{
                      flexShrink: 0,
                      fontSize: 22,
                      color: "var(--dim)",
                    }}
                  >
                    {m.timeLabel}
                  </span>
                </p>
                {m.subject !== thread.subject && (
                  <p
                    className="line-clamp-1"
                    style={{
                      marginTop: 4,
                      fontSize: 22,
                      fontWeight: 600,
                      lineHeight: 1.35,
                    }}
                  >
                    {m.subject}
                  </p>
                )}
                <p
                  style={{
                    marginTop: 6,
                    fontSize: 24,
                    lineHeight: 1.4,
                    whiteSpace: "pre-wrap",
                    overflowWrap: "break-word",
                  }}
                >
                  {m.excerpt}
                </p>
                {m.hasAttachment && (
                  <p
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      marginTop: 8,
                      fontSize: 22,
                      color: "var(--dim)",
                    }}
                  >
                    <Paperclip size={20} color="var(--row-icon)" aria-hidden />
                    Has attachment
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p
            style={{
              marginTop: 14,
              fontSize: 27,
              lineHeight: 1.4,
              whiteSpace: "pre-wrap",
              overflowWrap: "break-word",
            }}
          >
            {body}
          </p>
        )}
        {thread.draftText && (
          <div
            style={{
              marginTop: 22,
              padding: "18px 20px",
              borderRadius: 28,
              background: "var(--surface)",
            }}
          >
            <p style={{ fontSize: 22, fontWeight: 600, color: "var(--dim)" }}>
              {thread.draftLabel ?? "Draft"}
            </p>
            <p
              style={{
                marginTop: 8,
                fontSize: 27,
                lineHeight: 1.4,
                whiteSpace: "pre-wrap",
                overflowWrap: "break-word",
              }}
            >
              {thread.draftText}
            </p>
          </div>
        )}
      </div>

      <div style={{ flex: 1, minHeight: 24 }} />

      <div
        style={{
          paddingLeft: SIDE_PAD,
          paddingRight: SIDE_PAD,
          // 34px clears the 144px corner curve for the Close
          // pill's bottom arcs (clip audit 2026-12-07: at 28px
          // the arc tips grazed the squircle by ~3px).
          paddingBottom: "max(34px, env(safe-area-inset-bottom))",
        }}
      >
        {notice && (
          <p
            role="alert"
            style={{
              marginBottom: 14,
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
          onClick={() => handoff.mutate()}
          disabled={sent || handoff.isPending}
          aria-label={
            sent
              ? "Muse is on it"
              : `Continue with Muse about the email from ${thread.senderName}`
          }
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            width: "100%",
            height: 96,
            borderRadius: 999,
            background: "var(--action)",
            color: "var(--action-text)",
            fontSize: 31,
            fontWeight: 600,
            opacity: handoff.isPending ? 0.6 : 1,
          }}
        >
          {sent ? (
            <Check size={32} aria-hidden />
          ) : (
            <Sparkles size={32} aria-hidden />
          )}
          {sent
            ? "Muse's on it"
            : handoff.isPending
              ? "Sending…"
              : "Continue with Muse"}
        </button>
        <button
          type="button"
          className="pressable"
          onClick={onClose}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            width: "100%",
            height: 96,
            marginTop: 12,
            borderRadius: 999,
            background: "var(--dismiss)",
            color: "var(--dismiss-text)",
            fontSize: 31,
            fontWeight: 600,
          }}
        >
          <X size={32} aria-hidden />
          Close
        </button>
      </div>
    </div>
  );
}
