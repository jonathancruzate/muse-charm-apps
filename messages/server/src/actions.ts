// Actions for Messages (Charm App).
//
// The conversations themselves are a build-time snapshot embedded
// in the client. These actions are the agent handoffs: "Continue
// with Muse" (kind continue) records a durable request carrying
// one conversation's context and spawns a task in the main chat.
// The request carries a draft mode: "review" opens the draft
// discussion, "edit" opens it in editing mode (the user can also
// edit the draft text right in the read view before tapping; the
// edited text rides along as draftText with draftEdited set), and
// "send" asks the spawned agent to actually deliver the reply on
// the conversation's channel, but only after the user confirms the
// exact final text in the main chat. "Ask Muse to update Messages"
// (kind update_messages, createUpdateRequest) records a request in
// the same queue and spawns a task to re-extract the Messages
// space data and republish this app. Both insert first, then spawn;
// if the spawn fails, the unhandled row remains for the existing
// watcher backstop (listAgentRequests covers both kinds), and the
// handled flag is the single dedupe mechanism so instant + watcher
// can never double-post.

import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { desc, eq, isNull } from "drizzle-orm";
import * as schema from "./schema";

const requestShape = z.object({
  id: z.number(),
  kind: z.string(),
  conversationName: z.string(),
  channel: z.string(),
  latestMessage: z.string(),
  draftText: z.string(),
  draftMode: z.string(),
  createdAt: z.string(),
});

const createResponse = z.object({ id: z.number() });
const listResponse = z.object({ requests: z.array(requestShape) });
const okResponse = z.object({ ok: z.literal(true) });

export const Actions = {
  createAgentRequest: defineAction({
    description:
      "Records a Continue with Muse request for one conversation, in review, edit, or send draft mode, and immediately spawns an agent task to open the draft flow with the user in their main chat and mark the request handled; send mode delivers the reply on the conversation's channel only after the user confirms the exact final text in that chat. If spawning fails the unhandled row remains for the watcher backstop.",
    request: z.object({
      conversationName: z.string().trim().min(1).max(200),
      channel: z.string().trim().min(1).max(120),
      latestMessage: z.string().trim().min(1).max(8000),
      draftText: z.string().trim().min(1).max(8000),
      draftMode: z.enum(["review", "edit", "send"]).optional(),
      draftEdited: z.boolean().optional(),
      createdAt: z.string().datetime().optional(),
    }),
    response: createResponse,
    async handler(ctx, args): Promise<z.infer<typeof createResponse>> {
      const db = ctx.db<typeof schema>();
      const draftMode = args.draftMode ?? "review";
      const draftEdited = args.draftEdited ?? false;
      const result = await db
        .insert(schema.agentRequests)
        .values({
          kind: "continue",
          draftMode,
          conversationName: args.conversationName,
          channel: args.channel,
          latestMessage: args.latestMessage,
          draftText: args.draftText,
          createdAt: args.createdAt ? new Date(args.createdAt) : new Date(),
        })
        .returning({ id: schema.agentRequests.id });
      const inserted = result[0];
      if (!inserted) {
        throw new Error("createAgentRequest: insert returned no rows");
      }
      ctx.invalidateQueries();

      // Instant firing: spawn the discussion task at tap time, after
      // the durable insert. Insert-first is deliberate — if the spawn
      // fails, the unhandled row stays for the watcher backstop, and
      // handledAt remains the single dedupe mechanism.
      const requestId = inserted.id;
      const snapshot = {
        requestId,
        conversationName: args.conversationName,
        channel: args.channel,
        latestMessage: args.latestMessage,
        draftText: args.draftText,
        draftMode,
        draftEdited,
      };
      const modeIntro =
        draftMode === "send"
          ? `Handle a Send with Muse request from Messages (Charm App) right now. Request id: ${requestId}. Mode: send.`
          : draftMode === "edit"
            ? `Handle an Edit with Muse request from Messages (Charm App) right now. Request id: ${requestId}. Mode: edit.`
            : `Handle a Continue with Muse request from Messages (Charm App) right now. Request id: ${requestId}. Mode: review.`;
      const editedNote = draftEdited
        ? " The user already edited this draft text themselves in the app before tapping, so treat draftText as their current wording, not the original staged draft."
        : "";
      const stepOne =
        draftMode === "send"
          ? `1. Open the send flow with the user in their MAIN chat immediately: post a message there that names the conversation (conversationName) and its channel, quotes the latest message, and shows the exact draft text (draftText) that would be sent to the contact.${editedNote} Then STOP and wait for the user's reply in that chat: send nothing to the contact until they explicitly confirm the exact final text (they may confirm as-is or edit it first). Only after that explicit confirmation, send the final text to the contact on the conversation's own channel (channel), using the channel's established connector or lane (for example the Messenger connector for Messenger, the Google Voice connector for Google Voice, the Instagram Messages connector for Instagram, and the phone messaging lane for SMS and RCS), then post a short confirmation in the main chat naming the conversation and the exact text that was sent. If the channel has no working send lane, or the send fails, say so plainly in the main chat and do not claim it was sent. Never send to the contact without the user's explicit confirmation in the main chat.`
          : draftMode === "edit"
            ? `1. Open the draft editing session with the user in their MAIN chat immediately: post a message there that names the conversation (conversationName) and its channel, quotes the latest message, and presents the draft (draftText) as the current working text.${editedNote} Then edit it with them in that chat: apply the changes they ask for, show them the revised draft each time, and keep iterating until they are satisfied. Do not send anything to the contact yourself; if they ask to send the final version, confirm the exact final text with them first, then send it on the conversation's channel using the channel's established connector or lane, and confirm in the main chat what was sent.`
            : "1. Open the draft discussion with the user in their MAIN chat immediately: post a message there that names the conversation (conversationName) and its channel, quotes the latest message, presents the staged draft (draftText) for discussion, and invites the user to refine or approve the draft. Do not send anything to the contact yourself — the discussion is with the user about the draft.";
      const task = [
        modeIntro,
        "",
        "Conversation snapshot (JSON):",
        JSON.stringify(snapshot, null, 2),
        "",
        "What to do, in order:",
        stepOne,
        `2. After that first main-chat message is posted, invoke this app's (Messages (Charm App)) markAgentRequestHandled action with { id: ${requestId} } exactly once, so the request no longer lists as unhandled. (In send mode, marking handled only closes this handoff; the confirmation wait and the send itself continue in the main chat.)`,
        "If you cannot reach the main chat, do not mark the request handled; leave it unhandled so the existing watcher backstop can pick it up, and report the blocker in your result.",
      ].join("\n");
      try {
        await ctx.agent.spawnTask(task, {
          expectsAction: "markAgentRequestHandled",
          dedupeKey: `messages-continue-${requestId}`,
        });
      } catch {
        // Spawn failed: the durable unhandled row remains for the
        // watcher backstop. The tap itself succeeded, so still
        // return the id and let the client show "Muse is on it".
      }

      return { id: requestId };
    },
  }),

  createUpdateRequest: defineAction({
    description:
      "Records an Ask Muse to update Messages request (kind update_messages) in the same agent-request queue and immediately spawns an agent task to re-extract the Messages space data, republish this app with the fresh snapshot, report the new as-of time in the main chat, and mark the request handled; if spawning fails the unhandled row remains for the watcher backstop.",
    request: z.object({
      asOfLabel: z.string().trim().min(1).max(120),
      createdAt: z.string().datetime().optional(),
    }),
    response: createResponse,
    async handler(ctx, args): Promise<z.infer<typeof createResponse>> {
      const db = ctx.db<typeof schema>();
      const result = await db
        .insert(schema.agentRequests)
        .values({
          kind: "update_messages",
          conversationName: "Messages snapshot update",
          channel: "Messages (Charm App)",
          latestMessage: `Current snapshot as of ${args.asOfLabel}`,
          draftText:
            "Re-extract the current Messages space data and republish Messages (Charm App) with the fresh conversations.",
          createdAt: args.createdAt ? new Date(args.createdAt) : new Date(),
        })
        .returning({ id: schema.agentRequests.id });
      const inserted = result[0];
      if (!inserted) {
        throw new Error("createUpdateRequest: insert returned no rows");
      }
      ctx.invalidateQueries();
      const requestId = inserted.id;
      const task = [
        `Handle an Ask Muse to update Messages request from Messages (Charm App) right now. Request id: ${requestId}. Kind: update_messages. Current snapshot as of: ${args.asOfLabel}.`,
        "",
        "What to do, in order:",
        "1. Re-extract the current Messages space data: read the parent Messages space's conversation arrays programmatically, verbatim, exactly as the current snapshot in client/src/conversations.ts was extracted. Do not invent, edit, or drop a conversation.",
        "2. Republish Messages (Charm App) with the fresh conversations via an artifact edit: replace the snapshot data with the re-extracted conversations, preserving all other behavior, the Continue with Muse flow, and the computed as-of label (it derives from the newest conversation's timestamp, so it updates automatically).",
        "3. Report to the user in the main chat: post a message there saying Messages was updated and stating the new as-of time (the newest conversation's timestamp in the fresh snapshot).",
        `4. After the update is published and the main-chat report is posted, invoke this app's (Messages (Charm App)) markAgentRequestHandled action with { id: ${requestId} } exactly once, so the request no longer lists as unhandled.`,
        "If you cannot complete the update or reach the main chat, do not mark the request handled; leave it unhandled so the existing watcher backstop can pick it up, and report the blocker in your result.",
      ].join("\n");
      try {
        await ctx.agent.spawnTask(task, {
          expectsAction: "markAgentRequestHandled",
          dedupeKey: `messages-update-${requestId}`,
        });
      } catch {
        // Spawn failed: the durable unhandled row remains for the
        // watcher backstop. The tap itself succeeded.
      }
      return { id: requestId };
    },
  }),

  listAgentRequests: defineAction({
    description:
      "Lists the unhandled agent requests (Continue with Muse in review, edit, or send draft mode, kind continue with its draftMode, and Ask Muse to update Messages, kind update_messages), newest first, so the user's agent can pick them up.",
    request: z.object({}),
    response: listResponse,
    async handler(ctx): Promise<z.infer<typeof listResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.agentRequests)
        .where(isNull(schema.agentRequests.handledAt))
        .orderBy(desc(schema.agentRequests.id));
      return {
        requests: rows.map((row) => ({
          id: row.id,
          kind: row.kind,
          conversationName: row.conversationName,
          channel: row.channel,
          latestMessage: row.latestMessage,
          draftText: row.draftText,
          draftMode: row.draftMode,
          createdAt: row.createdAt.toISOString(),
        })),
      };
    },
  }),

  markAgentRequestHandled: defineAction({
    description:
      "Marks one agent request (Continue with Muse or update Messages) as handled by its id, so it no longer lists as unhandled.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.agentRequests)
        .set({ handledAt: new Date() })
        .where(eq(schema.agentRequests.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),
} satisfies ActionsModule;
