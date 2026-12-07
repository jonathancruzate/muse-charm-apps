// Actions for Muse Dash (Charm App).
//
// The app is fullstack: the Dash payload lives server-side in a single
// dash_state row and is replaced wholesale by a daily sync through
// replaceDashData. getState returns the current payload, or the fictional
// sample payload in sample-data.ts before the first sync.
//
// Continue with Muse handoffs follow the Charm skill's mechanism: the
// request is inserted durably FIRST (createAgentRequest), the in-app
// confirmation is immediate, and only then does the action fire
// ctx.agent.spawnTask with the request id and full snapshot so the agent
// opens the discussion in chat at once and closes the row through
// markAgentRequestHandled. If the spawn fails, the unhandled row remains
// and the agent-side watcher poll of listAgentRequests is the backstop;
// the handled flag is the single dedupe mechanism between the two paths.

import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";
import { SAMPLE_DASH_PAYLOAD } from "./sample-data";

// The Dash payload shape (see sample-data.ts for a full example).
// looseObject so a future refresh field survives the round trip instead of
// being stripped silently.
const dashItemSchema = z.looseObject({
  headline: z.string(),
  summary: z.string().default(""),
  details: z.string().default(""),
  status: z.string().default(""),
  date: z.string().default(""),
  request: z.string().optional(),
  thumb: z.string().optional(),
  thumbAlt: z.string().optional(),
});

const dashGroupSchema = z.looseObject({
  area: z.string(),
  tone: z.string().default(""),
  items: z.array(dashItemSchema).default([]),
});

const agendaEntrySchema = z.looseObject({
  time: z.string().default(""),
  title: z.string().default(""),
  detail: z.string().default(""),
  date: z.string().optional(),
});

const moduleSchema = z.looseObject({
  type: z.string().default(""),
  title: z.string().default(""),
  summary: z.string().default(""),
  details: z.string().default(""),
  metrics: z
    .array(z.looseObject({ label: z.string().default(""), value: z.string().default("") }))
    .optional(),
  teams: z
    .array(z.looseObject({ name: z.string().default(""), score: z.string().default("") }))
    .optional(),
  source: z.string().default(""),
  updatedAt: z.string().default(""),
  request: z.string().optional(),
});

const dashPayloadSchema = z.looseObject({
  profile: z.looseObject({
    name: z.string().default(""),
    dateLabel: z.string().default(""),
    updatedAt: z.string().default(""),
  }),
  groups: z.array(dashGroupSchema).default([]),
  agenda: z
    .looseObject({
      today: z.array(agendaEntrySchema).default([]),
      upcoming: z.array(agendaEntrySchema).default([]),
    })
    .default({ today: [], upcoming: [] }),
  basics: z.array(z.string()).default([]),
  crossword: z
    .looseObject({
      grid: z.array(z.string()).default([]),
      across: z.array(z.string()).default([]),
      down: z.array(z.string()).default([]),
    })
    .default({ grid: [], across: [], down: [] }),
  modules: z.array(moduleSchema).default([]),
});

export type DashPayload = z.infer<typeof dashPayloadSchema>;

const getStateResponse = z.object({
  state: dashPayloadSchema.nullable(),
});

const replaceResponse = z.object({
  ok: z.literal(true),
  itemCount: z.number(),
  needsYou: z.number(),
});

const createRequestResponse = z.object({
  id: z.number(),
  spawned: z.boolean(),
});

const okResponse = z.object({ ok: z.literal(true) });

export const Actions = {
  getState: defineAction({
    description:
      "Returns the current Muse Dash payload (profile, groups and items, agenda, basics, crossword, modules) stored for the Charm app, or the fictional sample payload before the first sync.",
    request: z.object({}),
    response: getStateResponse,
    async handler(ctx): Promise<z.infer<typeof getStateResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.dashState).limit(1);
      const row = rows[0];
      if (!row) return { state: dashPayloadSchema.parse(SAMPLE_DASH_PAYLOAD) };
      try {
        return { state: dashPayloadSchema.parse(JSON.parse(row.payload)) };
      } catch {
        return { state: null };
      }
    },
  }),

  replaceDashData: defineAction({
    description:
      "Replaces the stored Muse Dash payload wholesale with the given payload (a daily sync pushes fresh data through this action). Returns the stored item and needs-you counts.",
    request: z.object({ payload: dashPayloadSchema }),
    response: replaceResponse,
    async handler(ctx, args): Promise<z.infer<typeof replaceResponse>> {
      const db = ctx.db<typeof schema>();
      const payload = dashPayloadSchema.parse(args.payload);
      await db
        .insert(schema.dashState)
        .values({ id: 1, payload: JSON.stringify(payload), updatedAt: new Date() })
        .onConflictDoUpdate({
          target: schema.dashState.id,
          set: { payload: JSON.stringify(payload), updatedAt: new Date() },
        });
      let itemCount = 0;
      let needsYou = 0;
      for (const group of payload.groups) {
        itemCount += group.items.length;
        for (const item of group.items) {
          if (item.status === "needs_you") needsYou += 1;
        }
      }
      ctx.invalidateQueries();
      return { ok: true, itemCount, needsYou };
    },
  }),

  createAgentRequest: defineAction({
    description:
      "Records a durable Continue with Muse handoff from the Charm app (insert-first), then fires an agent task to open the discussion in chat immediately. Returns the request id and whether the instant spawn was dispatched.",
    request: z.object({
      kind: z.string().min(1).max(40).default("item"),
      headline: z.string().min(1).max(500),
      summary: z.string().max(4000).default(""),
      details: z.string().max(12000).default(""),
      status: z.string().max(40).default(""),
      groupArea: z.string().max(80).default(""),
      note: z.string().max(2000).default(""),
    }),
    response: createRequestResponse,
    async handler(ctx, args): Promise<z.infer<typeof createRequestResponse>> {
      const db = ctx.db<typeof schema>();
      const inserted = await db
        .insert(schema.agentRequests)
        .values({
          kind: args.kind,
          headline: args.headline,
          summary: args.summary,
          details: args.details,
          status: args.status,
          groupArea: args.groupArea,
          note: args.note,
          handled: 0,
        })
        .returning({ id: schema.agentRequests.id });
      const row = inserted[0];
      if (!row) throw new Error("createAgentRequest: insert returned no rows");
      const id = row.id;
      ctx.invalidateQueries();

      let spawned = false;
      try {
        const snapshot = [
          `Kind: ${args.kind}`,
          args.groupArea ? `Group: ${args.groupArea}` : null,
          args.status ? `Status: ${args.status}` : null,
          `Headline: ${args.headline}`,
          args.summary ? `Summary: ${args.summary}` : null,
          args.details ? `Details: ${args.details}` : null,
          args.note ? `Note from user: ${args.note}` : null,
        ]
          .filter(Boolean)
          .join("\n");
        await ctx.agent.spawnTask(
          [
            `The user tapped "Continue with Muse" in the Muse Dash (Charm App) on request #${id}. Open the discussion with them in the main chat now: present this item and ask how they want to proceed.`,
            "",
            snapshot,
            "",
            `When you have opened the discussion, mark the request handled by invoking the markAgentRequestHandled action of the muse-dash-charm-app artifact with { "id": ${id} }. Do not post the discussion twice: if the request is already handled when you check, stop.`,
          ].join("\n"),
          { dedupeKey: `charm-dash-handoff-${id}` },
        );
        spawned = true;
      } catch {
        // Insert-first: the unhandled row remains, and the agent-side
        // watcher poll of listAgentRequests is the backstop.
        spawned = false;
      }
      return { id, spawned };
    },
  }),

  listAgentRequests: defineAction({
    description:
      "Lists Continue with Muse handoff requests from the Charm app, oldest first. By default only unhandled requests (the watcher backstop reads these); set includeHandled to list all.",
    request: z.object({
      includeHandled: z.boolean().default(false),
      limit: z.number().int().positive().max(200).default(50),
    }),
    response: z.object({
      requests: z.array(
        z.object({
          id: z.number(),
          kind: z.string(),
          headline: z.string(),
          summary: z.string(),
          details: z.string(),
          status: z.string(),
          groupArea: z.string(),
          note: z.string(),
          handled: z.boolean(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.agentRequests)
        .orderBy(asc(schema.agentRequests.id))
        .limit(args.limit);
      return {
        requests: rows
          .filter((row) => args.includeHandled || row.handled === 0)
          .map((row) => ({
            id: row.id,
            kind: row.kind,
            headline: row.headline,
            summary: row.summary,
            details: row.details,
            status: row.status,
            groupArea: row.groupArea,
            note: row.note,
            handled: row.handled !== 0,
            createdAt: row.createdAt.toISOString(),
          })),
      };
    },
  }),

  markAgentRequestHandled: defineAction({
    description:
      "Marks one Continue with Muse handoff request as handled (the discussion has been opened in chat). The handled flag dedupes the instant spawn against the watcher backstop.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.agentRequests)
        .set({ handled: 1 })
        .where(eq(schema.agentRequests.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
