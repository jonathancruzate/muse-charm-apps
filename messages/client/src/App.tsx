// Messages (Charm App): a unified cross-platform conversation list
// at Charm scale, rebuilt fullstack so the read view's draft
// handoff buttons can pass a conversation to the user's agent.
//
// Two views: the main view (glance hero: how many conversations
// need a reply, the top two rows, one Muse blue primary pill; then ONE
// unified list, exactly one row per contact and one per group
// chat, newest first, channel badge and needs-reply dot per row)
// and the read view (latest message in large type, the staged
// draft in an editable field, and three handoff pills: Continue
// with Muse to review the draft with the agent, Edit with Muse
// to revise it together, and Send with Muse to have the agent
// deliver it on the conversation's channel after the user
// confirms the exact final text in the main chat; then one Close
// pill). Fully self-contained: the conversations are the app's
// own build-time snapshot of the Messages space, labeled with a
// quiet as-of line computed from the newest conversation; the
// only server calls are the app's own agent-request actions (the
// draft handoffs per conversation, and Ask Muse to update
// Messages for a fresh snapshot).

import { useRef, useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, PencilLine, SendHorizonal, Sparkles } from "lucide-react";
import { api } from "./api";
import type { Conversation } from "./conversations";
import {
AS_OF_LABEL,
NEEDS_REPLY,
SNAPSHOT_AS_OF_RAW,
SORTED_CONVERSATIONS,
channelLabel,
initials,
shortTime,
} from "./convUtils";

const TOP_PAD = "max(48px, env(safe-area-inset-top))";
const SIDE_PAD = 24;

type View = { kind: "main" } | { kind: "read"; name: string };

type DraftMode = "review" | "edit" | "send";

type HandoffVars = {
  conversation: Conversation;
  mode: DraftMode;
  draftText: string;
  draftEdited: boolean;
};

export function App() {
  const [view, setView] = useState<View>({ kind: "main" });
  const [sentKeys, setSentKeys] = useState<ReadonlySet<string>>(new Set());
  const [sendError, setSendError] = useState<string | null>(null);
  const [updateSent, setUpdateSent] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const sendRequest = useMutation({
    mutationFn: async (vars: HandoffVars) =>
      await api.createAgentRequest({
        conversationName: vars.conversation.name,
        channel: channelLabel(vars.conversation),
        latestMessage: vars.conversation.what,
        draftText: vars.draftText,
        draftMode: vars.mode,
        draftEdited: vars.draftEdited,
        createdAt: new Date().toISOString(),
      }),
    onSuccess: (_data, vars) => {
      setSendError(null);
      setSentKeys((prev) =>
        new Set(prev).add(`${vars.conversation.name}:${vars.mode}`),
      );
    },
    onError: (error) => {
      setSendError(
        error instanceof Error
          ? error.message
          : "That did not go through. Try again.",
      );
    },
  });

  const updateRequest = useMutation({
    mutationFn: async () =>
      await api.createUpdateRequest({
        asOfLabel: SNAPSHOT_AS_OF_RAW,
        createdAt: new Date().toISOString(),
      }),
    onSuccess: () => {
      setUpdateError(null);
      setUpdateSent(true);
    },
    onError: (error) => {
      setUpdateError(
        error instanceof Error
          ? error.message
          : "That did not go through. Try again.",
      );
    },
  });

  const openConversation = (c: Conversation) => {
    setSendError(null);
    setView({ kind: "read", name: c.name });
    window.scrollTo({ top: 0 });
  };

  if (view.kind === "read") {
    const conversation = SORTED_CONVERSATIONS.find((c) => c.name === view.name);
    if (conversation) {
      return (
        <ReadView
          key={conversation.name}
          conversation={conversation}
          sentModes={
            new Set(
              (["review", "edit", "send"] as DraftMode[]).filter((mode) =>
                sentKeys.has(`${conversation.name}:${mode}`),
              ),
            )
          }
          sendingMode={
            sendRequest.isPending
              ? (sendRequest.variables?.mode ?? null)
              : null
          }
          sendError={sendError}
          onHandoff={(mode, draftText, draftEdited) =>
            sendRequest.mutate({ conversation, mode, draftText, draftEdited })
          }
          onClose={() => setView({ kind: "main" })}
        />
      );
    }
  }

  const topTwo = SORTED_CONVERSATIONS.slice(0, 2);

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
          maxWidth: 640,
          margin: "0 auto",
        }}
      >
        {/* Glance: needs-reply hero, top two rows, one primary pill. */}
        <section
          className="flex flex-col items-center text-center"
          aria-label="Needs a reply"
        >
          <p
            style={{
              fontSize: 104,
              fontWeight: 700,
              lineHeight: 1,
            }}
          >
            {NEEDS_REPLY.length}
          </p>
          <p style={{ marginTop: 8, fontSize: 27, color: "var(--dim)" }}>
            need a reply
          </p>
          <p style={{ marginTop: 6, fontSize: 22, color: "var(--dim)" }}>
            {AS_OF_LABEL}
          </p>
        </section>

        <div
          className="flex flex-col"
          style={{ gap: 14, marginTop: 30 }}
          aria-label="Latest conversations"
        >
          {topTwo.map((c) => (
            <ConversationRow
              key={c.name}
              conversation={c}
              onOpen={() => openConversation(c)}
            />
          ))}
        </div>

        <button
          type="button"
          className="pressable"
          aria-label="See all conversations"
          onClick={() =>
            listRef.current?.scrollIntoView({ behavior: "smooth" })
          }
          style={{
            marginTop: 22,
            width: "100%",
            minHeight: 96,
            borderRadius: 999,
            border: "none",
            background: "var(--primary)",
            color: "var(--primary-text)",
            fontSize: 31,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          See all conversations
        </button>

        <button
          type="button"
          className="pressable"
          aria-label="Ask Muse to update Messages"
          disabled={updateSent || updateRequest.isPending}
          onClick={() => updateRequest.mutate()}
          style={{
            marginTop: 14,
            width: "100%",
            minHeight: 96,
            borderRadius: 999,
            border: "none",
            background: "var(--primary)",
            color: "var(--primary-text)",
            fontSize: 31,
            fontWeight: 600,
            cursor: updateSent ? "default" : "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            opacity: updateRequest.isPending ? 0.6 : 1,
          }}
        >
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              maxWidth: "100%",
              padding: "0 8px",
            }}
          >
            {updateSent ? (
              <Check size={32} aria-hidden="true" style={{ flexShrink: 0 }} />
            ) : (
              <Sparkles
                size={32}
                aria-hidden="true"
                style={{ flexShrink: 0 }}
              />
            )}
            <span style={{ textAlign: "center", lineHeight: 1.15 }}>
              {updateSent
                ? "Muse is on it, check chat"
                : updateRequest.isPending
                  ? "Sending…"
                  : "Ask Muse to update Messages"}
            </span>
          </span>
        </button>
        {updateError ? (
          <p
            role="alert"
            style={{ marginTop: 12, fontSize: 22, color: "#e0655f" }}
          >
            {updateError}
          </p>
        ) : null}

        {/* The one unified list. */}
        <div ref={listRef} style={{ scrollMarginTop: 24 }}>
          <h2
            style={{
              marginTop: 44,
              fontSize: 30,
              fontWeight: 600,
              lineHeight: 1.4,
            }}
          >
            All conversations
          </h2>
          <div
            className="flex flex-col"
            style={{ gap: 14, marginTop: 18 }}
          >
            {SORTED_CONVERSATIONS.map((c) => (
              <ConversationRow
                key={c.name}
                conversation={c}
                onOpen={() => openConversation(c)}
              />
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}

function ConversationRow({
  conversation,
  onOpen,
}: {
  conversation: Conversation;
  onOpen: () => void;
}) {
  const needsReply = conversation.kind === "Needs a reply";
  return (
    <button
      type="button"
      className="pressable"
      aria-label={`Open conversation with ${conversation.name}`}
      onClick={onOpen}
      style={{
        width: "100%",
        minHeight: 112,
        borderRadius: 26,
        border: "none",
        background: "var(--surface)",
        color: "var(--text)",
        padding: "18px 20px",
        display: "flex",
        gap: 16,
        alignItems: "flex-start",
        textAlign: "left",
        cursor: "pointer",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          flexShrink: 0,
          width: 60,
          height: 60,
          borderRadius: "50%",
          background: conversation.color,
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 24,
          fontWeight: 700,
        }}
      >
        {initials(conversation.name)}
      </span>
      <span style={{ minWidth: 0, flex: 1 }}>
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <span
            className="line-clamp-1"
            style={{ fontSize: 27, fontWeight: 600, lineHeight: 1.3, minWidth: 0 }}
          >
            {conversation.name}
          </span>
          {needsReply ? (
            <span
              aria-label="Needs a reply"
              title="Needs a reply"
              style={{
                flexShrink: 0,
                width: 14,
                height: 14,
                borderRadius: "50%",
                background: "var(--accent)",
              }}
            />
          ) : null}
        </span>
        <span
          className="line-clamp-2"
          style={{
            marginTop: 4,
            fontSize: 22,
            lineHeight: 1.4,
            color: "var(--dim)",
          }}
        >
          {conversation.what}
        </span>
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 8,
            flexWrap: "wrap",
          }}
        >
          <span
            style={{
              fontSize: 22,
              lineHeight: 1.2,
              padding: "4px 12px",
              borderRadius: 999,
              border: "1px solid var(--border)",
              background: "var(--surface-dim)",
              color: "var(--text)",
            }}
          >
            {channelLabel(conversation)}
          </span>
          <span style={{ fontSize: 22, color: "var(--dim)" }}>
            {shortTime(conversation.lastLabel)}
          </span>
        </span>
      </span>
    </button>
  );
}

function ReadView({
  conversation,
  sentModes,
  sendingMode,
  sendError,
  onHandoff,
  onClose,
}: {
  conversation: Conversation;
  sentModes: ReadonlySet<DraftMode>;
  sendingMode: DraftMode | null;
  sendError: string | null;
  onHandoff: (mode: DraftMode, draftText: string, draftEdited: boolean) => void;
  onClose: () => void;
}) {
  const [draftText, setDraftText] = useState(conversation.draft);
  const draftEdited = draftText.trim() !== conversation.draft.trim();
  const draftBlank = draftText.trim().length === 0;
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
          maxWidth: 640,
          margin: "0 auto",
        }}
      >
        <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
          <span
            aria-hidden="true"
            style={{
              flexShrink: 0,
              width: 68,
              height: 68,
              borderRadius: "50%",
              background: conversation.color,
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 27,
              fontWeight: 700,
            }}
          >
            {initials(conversation.name)}
          </span>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ fontSize: 30, fontWeight: 600, lineHeight: 1.3 }}>
              {conversation.name}
            </h2>
            <p style={{ marginTop: 2, fontSize: 22, color: "var(--dim)" }}>
              {conversation.rel}
            </p>
          </div>
        </div>

        <p
          style={{
            marginTop: 18,
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <span
            style={{
              fontSize: 22,
              lineHeight: 1.2,
              padding: "4px 12px",
              borderRadius: 999,
              border: "1px solid var(--border)",
              background: "var(--surface-dim)",
            }}
          >
            {channelLabel(conversation)}
          </span>
          <span style={{ fontSize: 22, color: "var(--dim)" }}>
            {shortTime(conversation.lastLabel)}
          </span>
          {conversation.kind ? (
            <span style={{ fontSize: 22, color: "var(--dim)" }}>
              {conversation.kind}
            </span>
          ) : null}
        </p>

        <h3
          style={{
            marginTop: 34,
            fontSize: 24,
            fontWeight: 600,
            color: "var(--dim)",
          }}
        >
          Latest message
        </h3>
        <p style={{ marginTop: 8, fontSize: 27, lineHeight: 1.4 }}>
          {conversation.what}
        </p>
        <p style={{ marginTop: 10, fontSize: 22, lineHeight: 1.4, color: "var(--dim)" }}>
          Photos, videos, Snaps, and shares mentioned here: ask Muse below to see them.
        </p>

        <h3
          style={{
            marginTop: 34,
            fontSize: 24,
            fontWeight: 600,
            color: "var(--dim)",
          }}
        >
          {conversation.draftLabel}
        </h3>
        <label
          htmlFor="draft-editor"
          style={{ fontSize: 22, color: "var(--dim)", display: "block", marginTop: 6 }}
        >
          Tap the draft to edit it before handing it to Muse.
        </label>
        <textarea
          id="draft-editor"
          aria-label={`Draft reply to ${conversation.name}`}
          value={draftText}
          onChange={(event) => setDraftText(event.target.value)}
          rows={6}
          maxLength={8000}
          style={{
            marginTop: 10,
            width: "100%",
            boxSizing: "border-box",
            borderRadius: 26,
            border: "none",
            background: "var(--surface)",
            color: "var(--text)",
            padding: "20px 22px",
            fontSize: 27,
            lineHeight: 1.4,
            fontFamily: "inherit",
            resize: "vertical",
          }}
        />

        <div
          className="flex flex-col"
          style={{ gap: 14, marginTop: 34 }}
        >
          <HandoffPill
            mode="review"
            conversationName={conversation.name}
            idleLabel="Continue with Muse"
            idleMaxWidth={225}
            icon={
              <Sparkles size={32} aria-hidden="true" style={{ flexShrink: 0 }} />
            }
            sent={sentModes.has("review")}
            sending={sendingMode === "review"}
            anySending={sendingMode !== null}
            disabled={draftBlank}
            onTap={() => onHandoff("review", draftText, draftEdited)}
          />
          <HandoffPill
            mode="edit"
            conversationName={conversation.name}
            idleLabel="Edit draft with Muse"
            icon={
              <PencilLine size={32} aria-hidden="true" style={{ flexShrink: 0 }} />
            }
            sent={sentModes.has("edit")}
            sending={sendingMode === "edit"}
            anySending={sendingMode !== null}
            disabled={draftBlank}
            onTap={() => onHandoff("edit", draftText, draftEdited)}
          />
          <HandoffPill
            mode="send"
            conversationName={conversation.name}
            idleLabel="Send draft with Muse"
            icon={
              <SendHorizonal
                size={32}
                aria-hidden="true"
                style={{ flexShrink: 0 }}
              />
            }
            sent={sentModes.has("send")}
            sending={sendingMode === "send"}
            anySending={sendingMode !== null}
            disabled={draftBlank}
            onTap={() => onHandoff("send", draftText, draftEdited)}
          />
        </div>
        <p style={{ marginTop: 14, fontSize: 22, lineHeight: 1.4, color: "var(--dim)" }}>
          Send opens a confirmation in chat first. Muse sends only the
          exact text you confirm there.
        </p>
        {sendError ? (
          <p
            role="alert"
            style={{ marginTop: 12, fontSize: 22, color: "#e0655f" }}
          >
            {sendError}
          </p>
        ) : null}

        <button
          type="button"
          className="pressable"
          aria-label="Close conversation"
          onClick={onClose}
          style={{
            marginTop: 16,
            width: "100%",
            minHeight: 96,
            borderRadius: 999,
            border: "1px solid var(--dismiss)",
            background: "var(--dismiss)",
            color: "var(--dismiss-text)",
            fontSize: 31,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Close
        </button>
      </main>
    </div>
  );
}

// One draft handoff pill: review, edit, and send share the Muse
// blue primary pill treatment and the Sparkles-family mark (mode icon
// idle, Check on success, "Muse is on it" once handed off).
function HandoffPill({
  mode,
  conversationName,
  idleLabel,
  idleMaxWidth,
  icon,
  sent,
  sending,
  anySending,
  disabled,
  onTap,
}: {
  mode: DraftMode;
  conversationName: string;
  idleLabel: string;
  idleMaxWidth?: number;
  icon: ReactNode;
  sent: boolean;
  sending: boolean;
  anySending: boolean;
  disabled: boolean;
  onTap: () => void;
}) {
  const ariaAction =
    mode === "send"
      ? `Send the draft to ${conversationName} with Muse`
      : mode === "edit"
        ? `Edit the draft for ${conversationName} with Muse`
        : `Continue with Muse about ${conversationName}`;
  return (
    <button
      type="button"
      className="pressable"
      aria-label={ariaAction}
      disabled={sent || anySending || disabled}
      onClick={onTap}
      style={{
        width: "100%",
        minHeight: 96,
        borderRadius: 999,
        border: "none",
        background: "var(--primary)",
        color: "var(--primary-text)",
        fontSize: 31,
        fontWeight: 600,
        cursor: sent ? "default" : "pointer",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        opacity: sending ? 0.6 : disabled && !sent ? 0.5 : 1,
      }}
    >
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          maxWidth: "100%",
          padding: "0 8px",
        }}
      >
        {sent ? (
          <Check size={32} aria-hidden="true" style={{ flexShrink: 0 }} />
        ) : (
          icon
        )}
        <span
          style={{
            textAlign: "center",
            lineHeight: 1.15,
            maxWidth: sending || sent ? undefined : idleMaxWidth,
          }}
        >
          {sent ? "Muse is on it" : sending ? "Sending…" : idleLabel}
        </span>
      </span>
    </button>
  );
}
