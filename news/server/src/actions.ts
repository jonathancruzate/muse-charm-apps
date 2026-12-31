// Actions for News (slug: news): a stored edition of top headlines
// plus the Continue with Muse in-Space chat (contract v3).
//
// The client renders only the stored edition. Muse publishes
// editions through publishStories (seed, daily refresh, on-demand
// Refresh). refreshNews records a durable refresh request and
// spawns an agent that gathers current top headlines from The
// Guardian, The New York Times, and Google News and republishes
// through publishStories.
//
// Continue v3: the app bar sparkle opens the in-Space chat pane;
// the composer exists only inside that pane. Per-story chips and
// composer messages call sendMessage with intent embedded-chat,
// the story context, and the origin binding; the spawned agent
// answers in the pane through postMuseReply and writes changes
// back to the origin story through applyContinueUpdate. The spawn
// task text explicitly forbids posting outside the Space.
//
// Continue with Muse: governed by the local-continue-with-muse
// skill (the local-continue-with-muse skill in the Muse environment)
// and its references/origin-loop-contract.md.
// continue_contract_version: 3

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, desc, eq, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";

const CONTINUE_CONTRACT_VERSION = 3;
const ORIGIN_SLUG = "news";

const storyShape = z.object({
  id: z.number(),
  itemKey: z.string(),
  headline: z.string(),
  source: z.string(),
  section: z.string().nullable(),
  summary: z.string(),
  url: z.string().nullable(),
  publishedAt: z.string(),
  status: z.string().nullable(),
  note: z.string().nullable(),
  updatedFromChatAt: z.number().nullable(),
});

const listStoriesResponse = z.object({
  stories: z.array(storyShape),
  asOf: z.string().nullable(),
});

const publishRequest = z.object({
  stories: z
    .array(
      z.object({
        headline: z.string().trim().min(1).max(300),
        source: z.string().trim().min(1).max(80),
        section: z.string().trim().max(60).optional().nullable(),
        summary: z.string().trim().min(1).max(1200),
        url: z.string().trim().max(2000).optional().nullable(),
        publishedAt: z.string().datetime({ offset: true }),
      }),
    )
    .min(1)
    .max(30),
});

const publishResponse = z.object({ count: z.number() });
const okResponse = z.object({ ok: z.literal(true) });
const createRequestResponse = z.object({
  id: z.number(),
  spawned: z.boolean(),
  originTag: z.string(),
  originItemKey: z.string(),
});
const refreshResponse = z.object({
  id: z.number(),
  spawned: z.boolean(),
  originTag: z.string(),
});
const sendMessageResponse = z.object({
  messageId: z.number(),
  requestId: z.number(),
  spawned: z.boolean(),
  originTag: z.string(),
  originItemKey: z.string(),
});
const postReplyResponse = z.object({
  ok: z.literal(true),
  deduped: z.boolean(),
  messageId: z.number().nullable(),
});

const agentRequestOut = z.object({
  id: z.number(),
  kind: z.string(),
  intent: z.string().nullable(),
  payload: z.string().nullable(),
  handled: z.boolean(),
  createdAt: z.string(),
  originSlug: z.string().nullable(),
  originItemKey: z.string().nullable(),
  originTag: z.string().nullable(),
  lastUpdateAt: z.number().nullable(),
});

const listRequestsResponse = z.object({
  requests: z.array(agentRequestOut),
  continueContractVersion: z.number(),
});

const messageOut = z.object({
  id: z.number(),
  role: z.string(),
  text: z.string(),
  requestId: z.number().nullable(),
  createdAt: z.string(),
});
const listMessagesResponse = z.object({ messages: z.array(messageOut) });

const applyContinueUpdateResponse = z.object({
  ok: z.literal(true),
  deduped: z.boolean().optional(),
  applied: z.array(z.string()).optional(),
  ignored: z.array(z.string()).optional(),
});

const continueUpdateOut = z.object({
  id: z.number(),
  updateId: z.string().nullable(),
  requestId: z.number().nullable(),
  originTag: z.string().nullable(),
  itemKey: z.string().nullable(),
  patch: z.record(z.string(), z.unknown()),
  changeNote: z.string().nullable(),
  createdAt: z.string(),
});

const listContinueUpdatesResponse = z.object({
  updates: z.array(continueUpdateOut),
  continueContractVersion: z.number(),
});

type AgentRequestRow = typeof schema.agentRequests.$inferSelect;

function parseLoggedPatch(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    /* malformed log patch reads as empty */
  }
  return {};
}

function agentRequestState(
  row: AgentRequestRow,
  lastUpdateAt: number | null = null,
): z.infer<typeof agentRequestOut> {
  return {
    id: row.id,
    kind: row.kind,
    intent: row.intent ?? null,
    payload: row.payload,
    handled: row.handled,
    createdAt: row.createdAt.toISOString(),
    originSlug: row.originSlug ?? null,
    originItemKey: row.originItemKey ?? null,
    originTag: row.originTag ?? null,
    lastUpdateAt,
  };
}

// Thin adapter: item key is the headline slug, stable across
// editions even though story row ids are replaced on publish.
function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return slug || "story";
}
function itemKeyOfHeadline(headline: string): string {
  return `story-${slugify(headline)}`;
}
function originTagFor(requestId: number, itemKey: string): string {
  return `continue-origin: ${ORIGIN_SLUG}:${requestId}:${itemKey}`;
}

let ensurePromise: Promise<void> | null = null;
async function ensureSchema(ctx: Ctx): Promise<void> {
  if (!ensurePromise) {
    ensurePromise = doEnsureSchema(ctx).catch((e) => {
      ensurePromise = null;
      throw e;
    });
  }
  return ensurePromise;
}
async function doEnsureSchema(ctx: Ctx): Promise<void> {
  const db = ctx.db<typeof schema>();
  const addCols = async (table: string, cols: [string, string][]) => {
    const existing = await db.all<{ name: string }>(
      sql.raw(`PRAGMA table_info(${table})`),
    );
    if (existing.length === 0) return;
    const names = new Set(existing.map((c) => c.name));
    for (const [name, type] of cols) {
      if (!names.has(name)) {
        await db.run(sql.raw(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`));
      }
    }
  };
  await addCols("agent_requests", [
    ["intent", "text"],
    ["origin_slug", "text"],
    ["origin_item_key", "text"],
    ["origin_tag", "text"],
  ]);
  await addCols("stories", [
    ["status", "text"],
    ["note", "text"],
    ["updated_from_chat_at", "integer"],
  ]);
  await db.run(sql`CREATE TABLE IF NOT EXISTS continue_updates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    update_id TEXT UNIQUE,
    request_id INTEGER,
    origin_tag TEXT,
    item_key TEXT,
    patch TEXT,
    change_note TEXT,
    created_at INTEGER NOT NULL
  )`);
  await db.run(sql`CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL,
    text TEXT NOT NULL,
    request_id INTEGER,
    reply_id TEXT UNIQUE,
    created_at INTEGER NOT NULL
  )`);
}

async function insertRequest(
  ctx: Ctx,
  args: {
    kind: string;
    intent: string;
    payload: string | null;
    itemKey: string;
  },
): Promise<{ id: number; originTag: string }> {
  const db = ctx.db<typeof schema>();
  const result = await db
    .insert(schema.agentRequests)
    .values({
      kind: args.kind,
      intent: args.intent,
      payload: args.payload,
      originSlug: ORIGIN_SLUG,
      originItemKey: args.itemKey,
    })
    .returning({ id: schema.agentRequests.id });
  const inserted = result[0];
  if (!inserted) throw new Error("insertRequest: insert returned no rows");
  const originTag = originTagFor(inserted.id, args.itemKey);
  await db
    .update(schema.agentRequests)
    .set({ originTag })
    .where(eq(schema.agentRequests.id, inserted.id));
  return { id: inserted.id, originTag };
}

async function spawnRefreshTask(
  ctx: Ctx,
  requestId: number,
  originTag: string,
): Promise<boolean> {
  const task = [
    `News refresh from the News Space (slug: news), request id ${requestId}. Gather the current top headlines and republish the Space's stored edition now.`,
    "",
    "What to do, in order:",
    "1. Read the current top stories from all three sources (run each CLI and use its real output only, never invent a headline):",
    "   - The Guardian: use your Guardian source tool to search \"United States\" --section us-news --limit 6, and the same with --section world and query \"world\". Use each item's trail text as the base for its summary.",
    "   - The New York Times: use your NYT source tool for the home top stories, limit 10. Use each item's abstract as the base for its summary.",
    "   - Google News (general headlines): use your news RSS source tool, limit 8. Strip the trailing outlet suffix from each title (the outlet is the item's source field). Include an RSS item only when its summary can be grounded in coverage of the same story from one of the other two sources.",
    "2. Build one edition of 10 to 14 stories: dedupe by normalized headline across sources, skip live blogs, keep a mix of U.S., world, and other top sections, newest first. Each story needs: headline, source (The Guardian, The New York Times, or the RSS outlet name), section, publishedAt (the source's own publication time as an ISO datetime), url when the source provides a real article URL (never a Google News redirect link), and a genuine 2 to 4 sentence summary written from the article's own abstract, trail text, or lede. Never invent facts a source did not report.",
    "3. Publish the edition by invoking this Space's publishStories action (artifact slug: news) exactly once with { \"stories\": [ ... ] }. It replaces the stored set and preserves chat-owned story fields where headlines match.",
    `4. Only after publishStories succeeds, invoke this Space's markAgentRequestHandled action (artifact slug: news) exactly once with { "requestId": ${requestId} }.`,
    "5. If gathering or publishing fails, do NOT call markAgentRequestHandled: leave the request unhandled so the backstop can retry it.",
    "",
    `- Request id: ${requestId}`,
    "- Kind: refresh_news",
    originTag,
  ].join("\n");
  try {
    await ctx.agent.spawnTask(task, {
      expectsAction: "publishStories",
      dedupeKey: `news-refresh-${requestId}`,
    });
    return true;
  } catch {
    return false;
  }
}

async function spawnChatTask(
  ctx: Ctx,
  args: {
    requestId: number;
    originTag: string;
    itemKey: string;
    text: string;
    context: Record<string, unknown> | null;
  },
): Promise<boolean> {
  const ctxLines: string[] = [];
  if (args.context) {
    for (const [k, v] of Object.entries(args.context)) {
      if (v == null || v === "") continue;
      ctxLines.push(`- ${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`);
    }
  }
  const task = [
    `In-Space chat message from the News Space (slug: news), request id ${args.requestId}. The user sent this inside the News Space's chat pane. Answer it there, in the pane.`,
    "",
    "Hard rules:",
    "- Answer ONLY inside the News Space chat pane, by invoking this Space's postMuseReply action (artifact slug: news) with a unique replyId, this requestId, and your reply text.",
    "- Do NOT post this discussion, or any part of your answer, outside the Space: no main chat message, no side chat, no other surface. The pane reply is the whole delivery.",
    "- If the discussion changes the origin story (a note, a corrected summary, a status), write it back in the same turn through this Space's applyContinueUpdate action (artifact slug: news) with the origin tag below, this request id, the item key, a unique updateId, a partial patch (status/summary/details/note), and a changeNote, then verify by read-back through listStories.",
    `- After posting the reply, invoke markAgentRequestHandled (artifact slug: news) with { "requestId": ${args.requestId} } if it is not already handled.`,
    "- Ground any news facts in the story context below or in fresh source reads (The Guardian / The New York Times / Google News source tools); never invent facts a source did not report. No em dashes in your reply.",
    "",
    `The user's message: ${args.text}`,
    ...(ctxLines.length ? ["", "Story context:", ...ctxLines] : []),
    "",
    `- Request id: ${args.requestId}`,
    "- Intent: embedded-chat",
    args.originTag,
  ].join("\n");
  try {
    await ctx.agent.spawnTask(task, {
      expectsAction: "postMuseReply",
      dedupeKey: `news-chat-${args.requestId}`,
    });
    return true;
  } catch {
    return false;
  }
}

export const Actions = {
  listStories: defineAction({
    description:
      "Lists the stored news edition, newest story first, with the edition's as-of time. The client renders only this stored data.",
    request: z.object({}),
    response: listStoriesResponse,
    async handler(ctx): Promise<z.infer<typeof listStoriesResponse>> {
      await ensureSchema(ctx);
      const db = ctx.db<typeof schema>();
      const allRows = await db
        .select()
        .from(schema.stories)
        .orderBy(desc(schema.stories.publishedAt));
      const rows = allRows.filter(
        (r) => r.status !== "dismissed" && r.status !== "done",
      );
      let asOf: Date | null = null;
      for (const row of allRows) {
        if (!asOf || row.fetchedAt > asOf) asOf = row.fetchedAt;
      }
      return {
        stories: rows.map((row) => ({
          id: row.id,
          itemKey: itemKeyOfHeadline(row.headline),
          headline: row.headline,
          source: row.source,
          section: row.section,
          summary: row.summary,
          url: row.url,
          publishedAt: row.publishedAt.toISOString(),
          status: row.status ?? null,
          note: row.note ?? null,
          updatedFromChatAt: row.updatedFromChatAt ?? null,
        })),
        asOf: asOf ? asOf.toISOString() : null,
      };
    },
  }),

  publishStories: defineAction({
    description:
      "Publishes a fresh edition of top stories, replacing the stored set: each story carries headline, source, optional section, a 2 to 4 sentence summary from the article's own lede, optional article URL, and its publication time. Chat-owned fields (status, note, updatedFromChatAt) are preserved where the headline matches. Called by Muse only.",
    request: publishRequest,
    response: publishResponse,
    async handler(ctx, args): Promise<z.infer<typeof publishResponse>> {
      await ensureSchema(ctx);
      const db = ctx.db<typeof schema>();
      const fetchedAt = new Date();
      // Preserve chat-owned fields where headline matches, and
      // reconcile against the write-back log.
      const existing = await db.select().from(schema.stories);
      const existingByKey = new Map(
        existing.map((r) => [itemKeyOfHeadline(r.headline), r]),
      );
      const updates = await db
        .select()
        .from(schema.continueUpdates)
        .orderBy(asc(schema.continueUpdates.id));
      const chatPatch = new Map<string, Record<string, unknown>>();
      for (const u of updates) {
        if (!u.itemKey || !u.patch) continue;
        const parsed = parseLoggedPatch(u.patch);
        chatPatch.set(u.itemKey, {
          ...(chatPatch.get(u.itemKey) ?? {}),
          ...parsed,
        });
      }
      const statements: BatchItem<"sqlite">[] = [
        db.delete(schema.stories),
        ...args.stories.map((story) => {
          const key = itemKeyOfHeadline(story.headline);
          const prev = existingByKey.get(key);
          const patch = chatPatch.get(key);
          const str = (v: unknown) =>
            typeof v === "string" && v.trim() ? v : null;
          return db.insert(schema.stories).values({
            headline: story.headline,
            source: story.source,
            section: story.section ?? null,
            summary:
              str(patch?.summary) ?? str(patch?.details) ?? story.summary,
            url: story.url ?? null,
            publishedAt: new Date(story.publishedAt),
            fetchedAt,
            status: prev?.status ?? str(patch?.status),
            note: prev?.note ?? str(patch?.note),
            updatedFromChatAt:
              prev?.updatedFromChatAt ?? (patch ? Date.now() : null),
          });
        }),
      ];
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      ctx.invalidateQueries();
      return { count: args.stories.length };
    },
  }),

  refreshNews: defineAction({
    description:
      "Starts a news refresh: records a durable refresh_news agent request and fires an agent task that gathers current top headlines from The Guardian, The New York Times, and Google News and republishes them through publishStories. This is the scheduled daily refresh entry point.",
    request: z.object({}),
    response: refreshResponse,
    async handler(ctx): Promise<z.infer<typeof refreshResponse>> {
      await ensureSchema(ctx);
      const { id, originTag } = await insertRequest(ctx, {
        kind: "refresh_news",
        intent: "refresh",
        payload: null,
        itemKey: "refresh-news",
      });
      ctx.invalidateQueries();
      const spawned = await spawnRefreshTask(ctx, id, originTag);
      return { id, spawned, originTag };
    },
  }),

  sendMessage: defineAction({
    description:
      "Sends a message into the News Space's in-Space chat (composer inside the sparkle-opened pane, and per-story suggested action chips): inserts the pane message and an agent request with intent embedded-chat, the story context, and the origin binding first, then spawns Muse to answer in the pane via postMuseReply with origin write-back. Returns messageId, requestId, spawned, and the origin tag.",
    request: z.object({
      text: z.string().trim().min(1).max(4000),
      intent: z.string().trim().max(60).optional(),
      originItemKey: z.string().trim().max(200).optional().nullable(),
      originContext: z
        .record(z.string(), z.unknown())
        .optional()
        .nullable(),
    }),
    response: sendMessageResponse,
    async handler(ctx, args): Promise<z.infer<typeof sendMessageResponse>> {
      await ensureSchema(ctx);
      const db = ctx.db<typeof schema>();
      const context = args.originContext ?? null;
      const headline =
        context && typeof context.headline === "string"
          ? context.headline
          : null;
      const itemKey =
        args.originItemKey ??
        (headline ? itemKeyOfHeadline(headline) : "news-chat");
      const { id: requestId, originTag } = await insertRequest(ctx, {
        kind: headline ? "news_story" : "embedded_chat",
        intent: args.intent ?? "embedded-chat",
        payload: JSON.stringify({ text: args.text, context }),
        itemKey,
      });
      const inserted = await db
        .insert(schema.messages)
        .values({ role: "user", text: args.text, requestId })
        .returning({ id: schema.messages.id });
      const messageId = inserted[0]?.id ?? 0;
      ctx.invalidateQueries();
      const spawned = await spawnChatTask(ctx, {
        requestId,
        originTag,
        itemKey,
        text: args.text,
        context,
      });
      return { messageId, requestId, spawned, originTag, originItemKey: itemKey };
    },
  }),

  postMuseReply: defineAction({
    description:
      "Posts Muse's reply into the News Space chat pane for one agent request. Idempotent on replyId: a retry returns deduped and posts nothing twice.",
    request: z.object({
      replyId: z.string().trim().min(1).max(200),
      requestId: z.number().int().positive().optional().nullable(),
      text: z.string().trim().min(1).max(8000),
    }),
    response: postReplyResponse,
    async handler(ctx, args): Promise<z.infer<typeof postReplyResponse>> {
      await ensureSchema(ctx);
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.messages)
        .where(eq(schema.messages.replyId, args.replyId))
        .limit(1);
      if (existing[0]) {
        return {
          ok: true as const,
          deduped: true,
          messageId: existing[0].id,
        };
      }
      const inserted = await db
        .insert(schema.messages)
        .values({
          role: "muse",
          text: args.text,
          requestId: args.requestId ?? null,
          replyId: args.replyId,
        })
        .returning({ id: schema.messages.id });
      if (args.requestId) {
        await db
          .update(schema.agentRequests)
          .set({ handled: true })
          .where(eq(schema.agentRequests.id, args.requestId));
      }
      ctx.invalidateQueries();
      return {
        ok: true as const,
        deduped: false,
        messageId: inserted[0]?.id ?? null,
      };
    },
  }),

  listMessages: defineAction({
    description:
      "Lists the in-Space chat pane messages, oldest first, each Muse reply carrying its requestId.",
    request: z.object({}),
    response: listMessagesResponse,
    async handler(ctx): Promise<z.infer<typeof listMessagesResponse>> {
      await ensureSchema(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.messages)
        .orderBy(asc(schema.messages.id));
      return {
        messages: rows.map((r) => ({
          id: r.id,
          role: r.role,
          text: r.text,
          requestId: r.requestId ?? null,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  createAgentRequest: defineAction({
    description:
      "Records a durable agent request and fires it instantly: kind refresh_news gathers and republishes fresh headlines; kind news_story (with the story snapshot) opens the story discussion in the in-Space chat pane. The insert lands first; if the spawn fails, the unhandled row remains for the backstop.",
    request: z.object({
      kind: z.enum(["news_story", "refresh_news", "embedded_chat"]),
      intent: z.string().trim().max(60).optional(),
      text: z.string().trim().max(4000).optional(),
      headline: z.string().trim().min(1).max(300).optional(),
      source: z.string().trim().min(1).max(80).optional(),
      summary: z.string().trim().min(1).max(1200).optional(),
      publishedAt: z.string().datetime({ offset: true }).optional(),
      section: z.string().trim().max(60).optional(),
      url: z.string().trim().max(2000).optional(),
      storyId: z.number().int().positive().optional(),
      originItemKey: z.string().trim().max(200).optional().nullable(),
    }),
    response: createRequestResponse,
    async handler(ctx, args): Promise<z.infer<typeof createRequestResponse>> {
      await ensureSchema(ctx);
      const db = ctx.db<typeof schema>();
      let headline = args.headline ?? "";
      if (args.kind === "news_story" && args.storyId) {
        const found = await db
          .select()
          .from(schema.stories)
          .where(eq(schema.stories.id, args.storyId))
          .limit(1);
        if (found[0]) headline = found[0].headline;
      }
      const itemKey =
        args.originItemKey ??
        (args.kind === "refresh_news"
          ? "refresh-news"
          : headline
            ? itemKeyOfHeadline(headline)
            : "news-chat");
      const context =
        args.kind === "news_story"
          ? {
              headline,
              source: args.source ?? "",
              summary: args.summary ?? "",
              publishedAt: args.publishedAt ?? null,
              section: args.section ?? null,
              url: args.url ?? null,
            }
          : null;
      const text =
        args.text ??
        (headline
          ? `Discuss this story with me: ${headline}`
          : "Refresh the headlines.");
      const { id, originTag } = await insertRequest(ctx, {
        kind: args.kind,
        intent:
          args.intent ??
          (args.kind === "refresh_news" ? "refresh" : "embedded-chat"),
        payload: JSON.stringify({ text, context }),
        itemKey,
      });
      if (args.kind !== "refresh_news") {
        await db
          .insert(schema.messages)
          .values({ role: "user", text, requestId: id });
      }
      ctx.invalidateQueries();
      const spawned =
        args.kind === "refresh_news"
          ? await spawnRefreshTask(ctx, id, originTag)
          : await spawnChatTask(ctx, {
              requestId: id,
              originTag,
              itemKey,
              text,
              context,
            });
      return { id, spawned, originTag, originItemKey: itemKey };
    },
  }),

  listAgentRequests: defineAction({
    description:
      "Lists agent requests, oldest first. By default only unhandled (the backstop read); set includeHandled to list all. Rows carry intent, origin binding, and lastUpdateAt; the response carries continueContractVersion 3.",
    request: z.object({
      includeHandled: z.boolean().default(false),
    }),
    response: listRequestsResponse,
    async handler(ctx, args): Promise<z.infer<typeof listRequestsResponse>> {
      await ensureSchema(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.agentRequests)
        .orderBy(asc(schema.agentRequests.id));
      const updates = await db
        .select()
        .from(schema.continueUpdates)
        .orderBy(asc(schema.continueUpdates.id));
      const lastByRequest = new Map<number, number>();
      for (const u of updates) {
        if (u.requestId != null) {
          lastByRequest.set(u.requestId, u.createdAt.getTime());
        }
      }
      return {
        requests: rows
          .filter((r) => args.includeHandled || !r.handled)
          .map((r) => agentRequestState(r, lastByRequest.get(r.id) ?? null)),
        continueContractVersion: CONTINUE_CONTRACT_VERSION,
      };
    },
  }),

  markAgentRequestHandled: defineAction({
    description:
      "Marks one agent request as handled so it no longer lists as unhandled.",
    request: z.object({
      requestId: z.number().int().positive().optional(),
      id: z.number().int().positive().optional(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await ensureSchema(ctx);
      const requestId = args.requestId ?? args.id;
      if (!requestId) throw new Error("markAgentRequestHandled: requestId is required");
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.agentRequests)
        .set({ handled: true })
        .where(eq(schema.agentRequests.id, requestId));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  applyContinueUpdate: defineAction({
    description:
      "Continue origin-loop contract v3 write-back: idempotent on updateId, appends to the continue_updates log, applies the patch to the origin story (status/summary/details/note; other fields logged and reported ignored), stamps updated_from_chat_at, never deletes. requestId may be null or omitted.",
    request: z.object({
      originTag: z.string().trim().max(500).optional().nullable(),
      requestId: z.number().int().positive().optional().nullable(),
      itemKey: z.string().trim().max(200).optional().nullable(),
      updateId: z.string().trim().min(1).max(200),
      patch: z.record(z.string(), z.unknown()),
      changeNote: z.string().trim().max(1000).optional().nullable(),
    }),
    response: applyContinueUpdateResponse,
    async handler(ctx, args): Promise<z.infer<typeof applyContinueUpdateResponse>> {
      await ensureSchema(ctx);
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.continueUpdates)
        .where(eq(schema.continueUpdates.updateId, args.updateId))
        .limit(1);
      if (existing[0]) return { ok: true as const, deduped: true };
      let itemKey = args.itemKey ?? null;
      if (!itemKey && args.originTag) {
        const m = args.originTag.match(/^continue-origin: [^:]+:\d+:(.+)$/);
        if (m?.[1]) itemKey = m[1];
      }
      if (!itemKey && args.requestId) {
        const req = await db
          .select()
          .from(schema.agentRequests)
          .where(eq(schema.agentRequests.id, args.requestId))
          .limit(1);
        itemKey = req[0]?.originItemKey ?? null;
      }
      await db.insert(schema.continueUpdates).values({
        updateId: args.updateId,
        requestId: args.requestId ?? null,
        originTag: args.originTag ?? null,
        itemKey,
        patch: JSON.stringify(args.patch),
        changeNote: args.changeNote ?? null,
      });
      const applied: string[] = [];
      const ignored: string[] = [];
      const storyRows = itemKey
        ? (await db.select().from(schema.stories)).filter(
            (r) => itemKeyOfHeadline(r.headline) === itemKey,
          )
        : [];
      const story = storyRows[0];
      const set: Partial<typeof schema.stories.$inferInsert> = {};
      for (const [field, value] of Object.entries(args.patch)) {
        const text =
          typeof value === "string" && value.trim() ? value.trim() : null;
        if (!story || !text) {
          ignored.push(field);
          continue;
        }
        if (field === "status") {
          set.status = text;
          applied.push(field);
        } else if (field === "summary") {
          set.summary = text;
          applied.push(field);
        } else if (field === "details" && !("summary" in args.patch)) {
          set.summary = text;
          applied.push(field);
        } else if (field === "note") {
          set.note = text;
          applied.push(field);
        } else ignored.push(field);
      }
      if (story && applied.length > 0) {
        set.updatedFromChatAt = Date.now();
        await db
          .update(schema.stories)
          .set(set)
          .where(eq(schema.stories.id, story.id));
      }
      ctx.invalidateQueries();
      return { ok: true as const, applied, ignored };
    },
  }),

  listContinueUpdates: defineAction({
    description:
      "Lists Continue origin-loop write-back log rows, newest last, optionally filtered by requestId or itemKey. Each patch is a JSON object; the response carries continueContractVersion 3.",
    request: z.object({
      requestId: z.number().int().positive().optional().nullable(),
      itemKey: z.string().trim().max(200).optional().nullable(),
    }),
    response: listContinueUpdatesResponse,
    async handler(ctx, args): Promise<z.infer<typeof listContinueUpdatesResponse>> {
      await ensureSchema(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.continueUpdates)
        .orderBy(asc(schema.continueUpdates.id));
      return {
        updates: rows
          .filter(
            (r) =>
              (args.requestId == null || r.requestId === args.requestId) &&
              (!args.itemKey || r.itemKey === args.itemKey),
          )
          .map((r) => ({
            id: r.id,
            updateId: r.updateId ?? null,
            requestId: r.requestId ?? null,
            originTag: r.originTag ?? null,
            itemKey: r.itemKey ?? null,
            patch: parseLoggedPatch(r.patch ?? null),
            changeNote: r.changeNote ?? null,
            createdAt: r.createdAt.toISOString(),
          })),
        continueContractVersion: CONTINUE_CONTRACT_VERSION,
      };
    },
  }),
} satisfies ActionsModule;
