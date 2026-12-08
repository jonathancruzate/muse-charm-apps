import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";
import { HOME_WALK, WORK_WALK } from "./walkSeed";

const stepSchema = z.object({
  instruction: z.string(),
  detail: z.string(),
  kind: z.enum(["walk", "transit", "arrive"]),
  distanceM: z.number().nonnegative().nullable().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});

type Step = z.infer<typeof stepSchema>;

const tripSchema = z.object({
  id: z.number(),
  slug: z.string(),
  name: z.string(),
  kind: z.string(),
  originLabel: z.string(),
  originAddress: z.string(),
  destLabel: z.string(),
  destAddress: z.string(),
  originLat: z.number().nullable(),
  originLng: z.number().nullable(),
  destLat: z.number().nullable(),
  destLng: z.number().nullable(),
  mode: z.string(),
  durationSec: z.number().nullable(),
  distanceM: z.number().nullable(),
  steps: z.array(stepSchema),
  status: z.string(),
  targetArrival: z.string().nullable(),
  syncedAt: z.string().nullable(),
  walkSteps: z.array(stepSchema),
  walkDistanceM: z.number().nullable(),
  walkPolyline: z.string().nullable(),
  walkStatus: z.string(),
  walkSyncedAt: z.string().nullable(),
});

type TripRow = typeof schema.trips.$inferSelect;

function parseSteps(json: string | null): Step[] {
  if (!json) return [];
  try {
    const parsed: unknown = JSON.parse(json);
    const check = z.array(stepSchema).safeParse(parsed);
    if (check.success) return check.data;
  } catch {
    return [];
  }
  return [];
}

function toTrip(row: TripRow): z.infer<typeof tripSchema> {
  const steps = parseSteps(row.stepsJson);
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    kind: row.kind,
    originLabel: row.originLabel,
    originAddress: row.originAddress,
    destLabel: row.destLabel,
    destAddress: row.destAddress,
    originLat: row.originLat,
    originLng: row.originLng,
    destLat: row.destLat,
    destLng: row.destLng,
    mode: row.mode,
    durationSec: row.durationSec,
    distanceM: row.distanceM,
    steps,
    status: row.status,
    targetArrival: row.targetArrival,
    syncedAt: row.syncedAt ? row.syncedAt.toISOString() : null,
    walkSteps: parseSteps(row.walkStepsJson),
    walkDistanceM: row.walkDistanceM,
    walkPolyline: row.walkPolyline,
    walkStatus: row.walkStatus,
    walkSyncedAt: row.walkSyncedAt ? row.walkSyncedAt.toISOString() : null,
  };
}

const WORK_STEPS: Step[] = [
  { instruction: "Walk to Maple St Station", detail: "Blue Line station", kind: "walk" },
  { instruction: "Take the Blue Line", detail: "Toward Downtown", kind: "transit" },
  { instruction: "Ride to Central Station", detail: "Downtown transfer station", kind: "transit" },
  { instruction: "Walk to Downtown Office", detail: "500 Main St", kind: "walk" },
  { instruction: "Arrive at the office", detail: "Downtown Office", kind: "arrive" },
];

const HOME_STEPS: Step[] = [
  { instruction: "Walk to Central Station", detail: "Blue Line station, Downtown", kind: "walk" },
  { instruction: "Ride to Maple St Station", detail: "Blue Line station", kind: "transit" },
  { instruction: "Walk home", detail: "100 Maple St", kind: "walk" },
  { instruction: "Arrive home", detail: "Maple Street Home", kind: "arrive" },
];

async function ensureSeed(ctx: Ctx): Promise<void> {
  const db = ctx.db<typeof schema>();
  const existing = await db.select({ id: schema.trips.id }).from(schema.trips).limit(1);
  if (existing.length === 0) {
    await db.insert(schema.trips).values([
      {
        slug: "to-work",
        name: "To Office",
        kind: "work",
        originLabel: "Maple Street Home",
        originAddress: "100 Maple St, Springfield",
        destLabel: "Downtown Office",
        destAddress: "500 Main St, Springfield",
        originLat: 39.7817,
        originLng: -89.6501,
        destLat: 39.7957,
        destLng: -89.6438,
        mode: "TRANSIT",
        durationSec: 1500,
        distanceM: 3200,
        stepsJson: JSON.stringify(WORK_STEPS),
        status: "verified",
        walkStepsJson: JSON.stringify(WORK_WALK.steps),
        walkDistanceM: WORK_WALK.distanceM,
        walkPolyline: WORK_WALK.polyline,
        walkStatus: "verified",
        walkSyncedAt: new Date(),
        sortOrder: 0,
        syncedAt: new Date(),
      },
      {
        slug: "to-home",
        name: "To Home",
        kind: "home",
        originLabel: "Downtown Office",
        originAddress: "500 Main St, Springfield",
        destLabel: "Maple Street Home",
        destAddress: "100 Maple St, Springfield",
        originLat: 39.7957,
        originLng: -89.6438,
        destLat: 39.7817,
        destLng: -89.6501,
        mode: "TRANSIT",
        durationSec: 1440,
        distanceM: 3200,
        stepsJson: JSON.stringify(HOME_STEPS),
        status: "verified",
        syncedAt: new Date(),
        walkStepsJson: JSON.stringify(HOME_WALK.steps),
        walkDistanceM: HOME_WALK.distanceM,
        walkPolyline: HOME_WALK.polyline,
        walkStatus: "verified",
        walkSyncedAt: new Date(),
        sortOrder: 1,
      },
    ]);
  } else {
    // Backfill the verified walking routes onto rows seeded before walking
    // directions existed; only fills trips that have no walk data yet, so
    // fresher synced walk routes are never overwritten.
    const seeds: Record<string, typeof WORK_WALK> = {
      "to-work": WORK_WALK,
      "to-home": HOME_WALK,
    };
    const all = await db.select().from(schema.trips);
    for (const row of all) {
      const seed = seeds[row.slug];
      if (seed && !row.walkStepsJson) {
        await db
          .update(schema.trips)
          .set({
            walkStepsJson: JSON.stringify(seed.steps),
            walkDistanceM: seed.distanceM,
            walkPolyline: seed.polyline,
            walkStatus: "verified",
            walkSyncedAt: new Date(),
          })
          .where(eq(schema.trips.id, row.id));
      }
      // The sample To Home transit route (1440s, 3200 m); fill it in only
      // where a row still has no transit time, never overwriting a fresher sync.
      if (row.slug === "to-home" && row.durationSec == null) {
        await db
          .update(schema.trips)
          .set({ durationSec: 1440, distanceM: 3200, status: "verified", syncedAt: new Date() })
          .where(eq(schema.trips.id, row.id));
      }
    }
  }
  const state = await db.select({ id: schema.syncState.id }).from(schema.syncState).limit(1);
  if (state.length === 0) {
    await db.insert(schema.syncState).values({ id: 1, lastStatus: "never" });
  }
}

const listResponse = z.object({
  trips: z.array(tripSchema),
  sync: z.object({
    lastSyncAt: z.string().nullable(),
    lastStatus: z.string(),
    lastMessage: z.string().nullable(),
  }),
});

const okResponse = z.object({ ok: z.literal(true) });
type OkResponse = z.infer<typeof okResponse>;

export const Actions = {
  ensureSeed: defineAction({
    description: "Seeds the saved home and work trips once, if the trips table is empty.",
    request: z.object({}),
    response: okResponse,
    handler: async (ctx): Promise<OkResponse> => {
      await ensureSeed(ctx);
      return { ok: true };
    },
  }),

  listTrips: defineAction({
    description: "Lists the saved trips with their verified routes, steps, and the last sync status.",
    request: z.object({}),
    response: listResponse,
    handler: async (ctx): Promise<z.infer<typeof listResponse>> => {
      await ensureSeed(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.trips).orderBy(asc(schema.trips.sortOrder), asc(schema.trips.id));
      const stateRows = await db.select().from(schema.syncState).limit(1);
      const state = stateRows[0];
      return {
        trips: rows.map(toTrip),
        sync: {
          lastSyncAt: state?.lastSyncAt ? state.lastSyncAt.toISOString() : null,
          lastStatus: state?.lastStatus ?? "never",
          lastMessage: state?.lastMessage ?? null,
        },
      };
    },
  }),

  saveSyncResults: defineAction({
    description: "Saves route data republished by Muse into the stored trips; called by Muse, not the UI, and never fetches anything itself.",
    request: z.object({
      results: z.array(
        z.object({
          slug: z.string().min(1).max(80),
          originLat: z.number().min(-90).max(90).nullable().optional(),
          originLng: z.number().min(-180).max(180).nullable().optional(),
          destLat: z.number().min(-90).max(90).nullable().optional(),
          destLng: z.number().min(-180).max(180).nullable().optional(),
          durationSec: z.number().int().positive().max(86400).nullable().optional(),
          distanceM: z.number().int().positive().max(1000000).nullable().optional(),
          steps: z.array(stepSchema).max(40).optional(),
          status: z.enum(["verified", "unavailable"]),
          walkSteps: z.array(stepSchema).max(80).optional(),
          walkDistanceM: z.number().int().positive().max(1000000).nullable().optional(),
          walkPolyline: z.string().max(20000).nullable().optional(),
          walkStatus: z.enum(["verified", "unavailable"]).optional(),
        }),
      ).max(50),
      message: z.string().max(500).optional(),
    }),
    response: z.object({ saved: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      let saved = 0;
      let anyUnavailable = false;
      for (const r of args.results) {
        const existingRows = await db
          .select()
          .from(schema.trips)
          .where(eq(schema.trips.slug, r.slug))
          .limit(1);
        const existing = existingRows[0];
        if (!existing) continue;
        if (r.status === "unavailable") anyUnavailable = true;
        if (r.walkStatus === "unavailable") anyUnavailable = true;
        await db
          .update(schema.trips)
          .set({
            originLat: r.originLat ?? existing.originLat,
            originLng: r.originLng ?? existing.originLng,
            destLat: r.destLat ?? existing.destLat,
            destLng: r.destLng ?? existing.destLng,
            durationSec: r.durationSec ?? existing.durationSec,
            distanceM: r.distanceM ?? existing.distanceM,
            stepsJson:
              r.steps && r.steps.length > 0 ? JSON.stringify(r.steps) : existing.stepsJson,
            status:
              r.status === "verified"
                ? "verified"
                : existing.durationSec != null
                  ? "stale"
                  : "unavailable",
            syncedAt: r.status === "verified" ? now : existing.syncedAt,
            walkStepsJson:
              r.walkSteps && r.walkSteps.length > 0
                ? JSON.stringify(r.walkSteps)
                : existing.walkStepsJson,
            walkDistanceM: r.walkDistanceM ?? existing.walkDistanceM,
            walkPolyline: r.walkPolyline ?? existing.walkPolyline,
            walkStatus:
              r.walkStatus === "verified"
                ? "verified"
                : r.walkStatus === "unavailable"
                  ? existing.walkDistanceM != null
                    ? "stale"
                    : "unavailable"
                  : existing.walkStatus,
            walkSyncedAt: r.walkStatus === "verified" ? now : existing.walkSyncedAt,
          })
          .where(eq(schema.trips.id, existing.id));
        saved += 1;
      }
      await db
        .update(schema.syncState)
        .set({
          lastSyncAt: now,
          lastStatus: anyUnavailable ? "partial" : "ok",
          lastMessage:
            args.message ??
            (anyUnavailable
              ? "One trip could not be updated. Its last saved time is kept and marked."
              : "Saved routes updated."),
        })
        .where(eq(schema.syncState.id, 1));
      ctx.invalidateQueries();
      return { saved };
    },
  }),

  addTrip: defineAction({
    description: "Adds a saved trip from two street addresses; its route data is filled in when Muse republishes it through the save action. Called by Muse only (there is no on-device add form): when the user provides the trip details in chat after an Ask Muse handoff.",
    request: z.object({
      name: z.string().trim().min(1).max(60),
      originAddress: z.string().trim().min(3).max(200),
      destAddress: z.string().trim().min(3).max(200),
      mode: z.enum(["TRANSIT", "WALK"]).default("TRANSIT"),
    }),
    response: z.object({ slug: z.string() }),
    async handler(ctx, args) {
      await ensureSeed(ctx);
      const db = ctx.db<typeof schema>();
      const slug =
        args.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 40) + `-${Date.now().toString(36)}`;
      const countRows = await db.select({ id: schema.trips.id }).from(schema.trips);
      await db.insert(schema.trips).values({
        slug,
        name: args.name,
        kind: "trip",
        originLabel: args.originAddress,
        originAddress: args.originAddress,
        destLabel: args.destAddress,
        destAddress: args.destAddress,
        mode: args.mode,
        status: "unverified",
        sortOrder: countRows.length + 1,
      });
      ctx.invalidateQueries();
      return { slug };
    },
  }),

  setTargetArrival: defineAction({
    description: "Sets or clears a trip's arrive-by time (HH:MM, 24-hour) used for its leave-by time.",
    request: z.object({
      slug: z.string().min(1).max(80),
      targetArrival: z
        .string()
        .regex(/^\d{2}:\d{2}$/)
        .nullable(),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<{ ok: true }> => {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.trips)
        .set({ targetArrival: args.targetArrival })
        .where(eq(schema.trips.slug, args.slug));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteTrip: defineAction({
    description: "Deletes one saved trip by slug.",
    request: z.object({ slug: z.string().min(1).max(80) }),
    response: okResponse,
    handler: async (ctx, args): Promise<{ ok: true }> => {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.trips).where(eq(schema.trips.slug, args.slug));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createAgentRequest: defineAction({
    description:
      "Records an Ask Muse to add a trip handoff and fires it instantly: after the durable insert, it spawns an agent task to open a conversation in the main chat asking the user for the trip name and from/to places, then mark the request handled. If the spawn fails, the unhandled row remains for the polling backstop.",
    request: z.object({}),
    response: z.object({ id: z.number() }),
    async handler(ctx): Promise<{ id: number }> {
      await ensureSeed(ctx);
      const db = ctx.db<typeof schema>();
      const result = await db
        .insert(schema.agentRequests)
        .values({ kind: "add_trip" })
        .returning({ id: schema.agentRequests.id });
      const inserted = result[0];
      if (!inserted) {
        throw new Error("createAgentRequest: insert returned no rows");
      }
      ctx.invalidateQueries();
      // Instant firing: spawn the conversation task at tap time. The
      // durable row above is inserted first, so if this spawn fails
      // the unhandled row remains and the polling backstop
      // (listAgentRequests) picks it up. The handled flag is the
      // single dedupe mechanism: whichever path (instant task or
      // backstop) opens the conversation first marks the row
      // handled, and the other path then sees no unhandled row, so
      // the conversation can never double-post.
      const handoffTask = [
        `Ask Muse handoff from Maps (Charm App), request id ${inserted.id}. The user tapped "Ask Muse to add a trip" in the Maps app. This was fired instantly at tap time; act on it now.`,
        "",
        "What to do, in order:",
        "1. Open a conversation with the user in their main chat immediately: post a message to the user in that main chat, in your own voice as the assistant, asking them for the trip details: the trip name, where it starts (the from place, a street address or a place name they use), where it goes (the to place), and whether it is mainly transit or walking. The Charm is touch-only with no working typed address entry, so the details must be collected here in chat.",
        `2. Only after that message has actually been posted, invoke this app's markAgentRequestHandled action (artifact slug: maps-charm-app) exactly once with { "requestId": ${inserted.id} }. That marks this handoff handled so the polling backstop does not post it again.`,
        "3. If you cannot post the message (for example the main chat cannot be reached), do NOT call markAgentRequestHandled: leave the request unhandled so the backstop can retry it.",
        "4. When the user replies in the main chat with the trip details, add the trip by invoking this app's addTrip action (artifact slug: maps-charm-app) with the name, originAddress, destAddress, and mode (TRANSIT unless they said walking), resolving place names to full street addresses yourself where you can, and confirm in the main chat that the trip was added. If you already hold verified route steps or times for it, save them through the app's save action; do not fetch routes at runtime on the app's behalf.",
        "",
        `- Request id: ${inserted.id}`,
        "- Kind: add_trip",
      ].join("\n");
      try {
        await ctx.agent.spawnTask(handoffTask, {
          expectsAction: "markAgentRequestHandled",
          dedupeKey: `maps-charm-handoff-${inserted.id}`,
        });
      } catch {
        // Spawn failed: leave the row unhandled for the backstop.
      }
      return { id: inserted.id };
    },
  }),

  listAgentRequests: defineAction({
    description:
      "Lists the unhandled Ask Muse handoff requests, oldest first, for the polling backstop.",
    request: z.object({}),
    response: z.object({
      requests: z.array(
        z.object({
          id: z.number(),
          kind: z.string(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.agentRequests)
        .where(eq(schema.agentRequests.handled, false))
        .orderBy(asc(schema.agentRequests.id));
      return {
        requests: rows.map((r) => ({
          id: r.id,
          kind: r.kind,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  markAgentRequestHandled: defineAction({
    description:
      "Marks one Ask Muse handoff request as handled so it no longer lists.",
    request: z.object({ requestId: z.number().int().positive() }),
    response: okResponse,
    handler: async (ctx, args): Promise<{ ok: true }> => {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.agentRequests)
        .set({ handled: true })
        .where(eq(schema.agentRequests.id, args.requestId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
