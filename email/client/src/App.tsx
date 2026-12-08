// Email (Charm App): a unified cross-mailbox inbox at Charm scale,
// surfaced like the Messages app: emails carrying a prepared draft
// reply lead everything, because those are the ones waiting on
// your review to respond.
//
// Three views: the glance (hero numeral for drafts ready for
// review when any exist, otherwise the unread count; the top two
// rows, draft-ready threads first; one Muse blue View all pill), the
// full list (a Ready for your review section of draft-ready
// threads, then all mail: one row per email thread, Gmail and
// Outlook conversations grouped, the same conversation across both
// mailboxes merged into one row, latest message as the preview, a
// Draft ready pill on rows carrying a prepared draft, a count pill
// when a thread holds more than one message, one quiet totals
// line), and the read view (large type: a Latest message section,
// then the draft in an editable card under its draft label, a Save
// draft pill when it changed, then the Continue with Muse
// architecture: Edit with Muse and Send with Muse pills, then
// Close). Both Muse pills record a durable handoff through
// createAgentRequest with an intent (edit or send) plus the current
// draft text, fire instantly into the main chat, and confirm in
// place with "Muse is on it": Edit opens an edit session that saves
// the approved final draft back via updateDraft; Send shows the
// exact final draft for your go-ahead, then replies through
// the matching mailbox connector and clears the draft via
// markDraftSent. The same flow covers a single email and a
// multi-message thread, whose draft replies to its latest message.
// Fully self-contained: all data comes from the app's own actions,
// nothing external opens.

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
  Pencil,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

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

function MailboxBadge({
  mailbox,
  inset = false,
}: {
  mailbox: Thread["mailbox"];
  inset?: boolean;
}) {
  return (
    <span
      style={{
        flexShrink: 0,
        padding: "3px 12px",
        borderRadius: 999,
        // Header chip on the black ground takes the row fill
        // (#2c2c2c); inside a row it takes the chip inset
        // (#1c1c1c) so it stays distinct from the row fill.
        background: inset ? "var(--surface-dim)" : "var(--surface)",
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
      aria-label={`Open email from ${thread.senderName}: ${thread.subject}${thread.hasDraft ? ". Draft ready for your review" : ""}`}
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
              background: "var(--surface-dim)",
              fontSize: 22,
              fontWeight: 600,
              color: "var(--text)",
            }}
            aria-label={`${thread.messageCount} messages in this thread`}
          >
            {thread.messageCount} messages
          </span>
        )}
        <MailboxBadge mailbox={thread.mailbox} inset />
      </span>
      {thread.hasDraft && (
        <span
          style={{
            display: "flex",
            alignItems: "center",
            marginTop: 8,
          }}
        >
          <span
            style={{
              padding: "3px 12px",
              borderRadius: 999,
              background: "var(--accent)",
              color: "var(--on-accent)",
              fontSize: 22,
              fontWeight: 600,
            }}
          >
            Draft ready
          </span>
        </span>
      )}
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
            background: "var(--action)",
            color: "var(--action-text)",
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
          background: "var(--action)",
          color: "var(--action-text)",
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
  const draftReady = inbox?.totals.draftReady ?? 0;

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
        ) : draftReady > 0 ? (
          <div>
            <p
              style={{ fontSize: 104, fontWeight: 700, lineHeight: 1 }}
              aria-label={`${inbox?.totals.draftReadyLabel ?? ""} drafts ready for your review`}
            >
              {inbox?.totals.draftReadyLabel}
            </p>
            <p style={{ marginTop: 6, fontSize: 24, color: "var(--dim)" }}>
              ready for your review
            </p>
            <p style={{ marginTop: 4, fontSize: 22, color: "var(--dim)" }}>
              {inbox?.totals.totalUnreadLabel} unread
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
            {(() => {
              const ready = threads.filter((t) => t.hasDraft);
              const rest = threads.filter((t) => !t.hasDraft);
              if (ready.length === 0) {
                return (
                  <div
                    className="flex flex-col"
                    style={{ gap: 14, marginTop: 26 }}
                  >
                    {threads.map((thread) => (
                      <ThreadRow
                        key={thread.id}
                        thread={thread}
                        onOpen={onOpen}
                      />
                    ))}
                  </div>
                );
              }
              return (
                <div>
                  <h2
                    style={{
                      marginTop: 30,
                      fontSize: 30,
                      fontWeight: 600,
                      lineHeight: 1.4,
                    }}
                  >
                    Ready for your review
                  </h2>
                  <div
                    className="flex flex-col"
                    style={{ gap: 14, marginTop: 16 }}
                  >
                    {ready.map((thread) => (
                      <ThreadRow
                        key={thread.id}
                        thread={thread}
                        onOpen={onOpen}
                      />
                    ))}
                  </div>
                  {rest.length > 0 && (
                    <>
                      <h2
                        style={{
                          marginTop: 36,
                          fontSize: 30,
                          fontWeight: 600,
                          lineHeight: 1.4,
                        }}
                      >
                        All mail
                      </h2>
                      <div
                        className="flex flex-col"
                        style={{ gap: 14, marginTop: 16 }}
                      >
                        {rest.map((thread) => (
                          <ThreadRow
                            key={thread.id}
                            thread={thread}
                            onOpen={onOpen}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>
              );
            })()}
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
  const [draft, setDraft] = useState(thread.draftText ?? "");
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [handoffIntent, setHandoffIntent] = useState<
    "edit" | "send" | null
  >(null);
  const [notice, setNotice] = useState<string | null>(null);

  const dirty = draft !== (thread.draftText ?? "");

  const saveDraft = useMutation({
    mutationFn: async () =>
      await api.updateDraft({ threadId: thread.id, draftText: draft }),
    onSuccess: () => {
      setSaved(true);
      setSaveError(null);
      void queryClient.invalidateQueries({ queryKey: ["inbox"] });
    },
    onError: (e) =>
      setSaveError(
        e instanceof Error ? e.message : "That draft did not save.",
      ),
  });

  const handoff = useMutation({
    mutationFn: async (intent: "edit" | "send") => {
      // Persist any on-Charm edit first so the app, the handoff
      // snapshot, and the agent all carry the same draft text.
      if (dirty) {
        await api.updateDraft({ threadId: thread.id, draftText: draft });
      }
      return await api.createAgentRequest({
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
        draftText: draft,
        intent,
        createdAt: new Date().toISOString(),
      });
    },
    onSuccess: (_data, intent) => {
      setHandoffIntent(intent);
      setNotice(null);
      void queryClient.invalidateQueries({ queryKey: ["agent-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["inbox"] });
    },
    onError: (e) =>
      setNotice(
        e instanceof Error ? e.message : "That did not send to Muse.",
      ),
  });

  const body = thread.bodyExcerpt ?? thread.preview;
  const hasDraftText = draft.trim().length > 0;
  const handoffBusy = handoff.isPending;
  const handoffDone = handoffIntent !== null;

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
        <h3
          style={{
            marginTop: 26,
            fontSize: 24,
            fontWeight: 600,
            color: "var(--dim)",
          }}
        >
          Latest message
        </h3>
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
        <h3
          style={{
            marginTop: 30,
            fontSize: 24,
            fontWeight: 600,
            color: "var(--dim)",
          }}
        >
          {thread.draftLabel ?? "Draft reply"}
        </h3>
        <div
          style={{
            marginTop: 10,
            padding: "18px 20px",
            borderRadius: 28,
            background: "var(--surface)",
          }}
        >
          <label
            htmlFor="draft-editor"
            style={{ fontSize: 22, color: "var(--dim)" }}
          >
            {thread.draftText
              ? "Tap the draft to edit it here, or use Muse below."
              : "No draft yet. Type one here, or tap Edit with Muse and Muse will draft it with you in chat."}
          </label>
          <textarea
            id="draft-editor"
            {...FIELDS.updateDraft.draftText}
            aria-label="Draft reply, editable"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setSaved(false);
            }}
            rows={5}
            placeholder="Write your reply…"
            style={{
              display: "block",
              width: "100%",
              marginTop: 10,
              padding: 0,
              border: "none",
              outline: "none",
              resize: "vertical",
              background: "transparent",
              color: "var(--text)",
              fontSize: 27,
              lineHeight: 1.4,
              fontFamily: "inherit",
            }}
          />
          {(dirty || saved || saveError) && (
            <div style={{ marginTop: 12 }}>
              {saveError ? (
                <p role="alert" style={{ fontSize: 22, color: "var(--danger)" }}>
                  {saveError}
                </p>
              ) : saved && !dirty ? (
                <p
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    fontSize: 22,
                    color: "var(--dim)",
                  }}
                >
                  <Check size={22} aria-hidden /> Draft saved
                </p>
              ) : (
                <button
                  type="button"
                  className="pressable"
                  onClick={() => saveDraft.mutate()}
                  disabled={saveDraft.isPending}
                  aria-label="Save draft"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 10,
                    height: 72,
                    padding: "0 28px",
                    borderRadius: 999,
                    background: "var(--action)",
                    color: "var(--action-text)",
                    fontSize: 24,
                    fontWeight: 600,
                    opacity: saveDraft.isPending ? 0.6 : 1,
                  }}
                >
                  <Save size={26} aria-hidden />
                  {saveDraft.isPending ? "Saving…" : "Save draft"}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div style={{ flex: 1, minHeight: 24 }} />

      <div
        style={{
          paddingLeft: SIDE_PAD,
          paddingRight: SIDE_PAD,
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
          onClick={() => handoff.mutate("edit")}
          disabled={handoffDone || handoffBusy}
          aria-label={
            handoffIntent === "edit"
              ? "Muse is on it, editing the draft"
              : `Edit draft with Muse for the email from ${thread.senderName}`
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
            opacity: handoffBusy && !handoffDone ? 0.6 : 1,
          }}
        >
          {handoffIntent === "edit" ? (
            <Check size={32} aria-hidden />
          ) : (
            <Pencil size={32} aria-hidden />
          )}
          {handoffIntent === "edit"
            ? "Muse is on it"
            : handoffBusy
              ? "Sending…"
              : "Edit with Muse"}
        </button>
        <button
          type="button"
          className="pressable"
          onClick={() => handoff.mutate("send")}
          disabled={handoffDone || handoffBusy || !hasDraftText}
          aria-label={
            handoffIntent === "send"
              ? "Muse is on it, sending the draft"
              : `Send draft with Muse to ${thread.senderName}`
          }
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            width: "100%",
            height: 96,
            marginTop: 12,
            borderRadius: 999,
            background: "var(--action)",
            color: "var(--action-text)",
            fontSize: 31,
            fontWeight: 600,
            opacity: !hasDraftText ? 0.45 : handoffBusy ? 0.6 : 1,
          }}
        >
          {handoffIntent === "send" ? (
            <Check size={32} aria-hidden />
          ) : (
            <Send size={32} aria-hidden />
          )}
          {handoffIntent === "send"
            ? "Muse is on it"
            : "Send with Muse"}
        </button>
        {!hasDraftText && !handoffDone && (
          <p
            style={{
              marginTop: 10,
              fontSize: 22,
              color: "var(--dim)",
              textAlign: "center",
            }}
          >
            Write or draft a reply above to send it.
          </p>
        )}
        <p
          style={{
            marginTop: 10,
            fontSize: 22,
            color: "var(--dim)",
            textAlign: "center",
          }}
        >
          <Sparkles size={20} aria-hidden style={{ verticalAlign: -3 }} />{" "}
          Continue with Muse opens in your main chat. Send confirms the
          exact draft there first.
        </p>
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

