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

async function startSync(ctx: Ctx): Promise<{ started: boolean; message: string }> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.trips).orderBy(asc(schema.trips.sortOrder));
  if (rows.length === 0) return { started: false, message: "No trips to sync yet." };
  const lines = rows
    .map(
      (t) =>
        `- slug "${t.slug}": geocode "${t.originAddress}" and "${t.destAddress}", then route --mode ${t.mode} from the origin address to the destination address, and also route --mode WALK between the same two addresses for the walking directions.`,
    )
    .join("\n");
  const result = await ctx.agent.spawnTask(
    [
      "Refresh the saved trips in the Maps (Charm App) space using your configured Google Maps Platform lane only.",
      "Use your Maps data source CLI, which must expose two operations: geocode --address \"<address>\" and route --from \"<origin>\" --to \"<destination>\" --mode <MODE> (see the README, Adapting, for the expected output shape).",
      "Trips to refresh:",
      lines,
      "For each trip, report: slug, originLat, originLng, destLat, destLng from the geocode geometry.location, durationSec (parse the route duration string like \"1500s\" to an integer number of seconds), distanceM from the route, and status \"verified\" when both geocode and route succeeded.",
      "Walking directions: for the WALK route call, the CLI output's route.steps array holds the real turn-by-turn steps. Report them as walkSteps: for each step, instruction is the first line of the step's instruction text, detail is any remaining lines joined with \" · \" (empty string when there are none), kind is \"walk\", distanceM is the step's distanceMeters, and lat/lng are the step's endLat/endLng (the maneuver point at the end of that leg). Also report walkDistanceM (the WALK route's distanceMeters), walkPolyline (the WALK route's polyline string), and walkStatus \"verified\" when the WALK call succeeded.",
      "If a call returns a quota error (403/429 about quota) or fails, report that trip with status \"unavailable\" (or walkStatus \"unavailable\" when only the WALK call failed) and no invented numbers. Never estimate a duration, a distance, a coordinate, or a step.",
      "Keep each trip's existing saved transit steps; do not invent new transit step-by-step instructions. Pass steps as an empty array for trips you update so the stored steps are preserved by omission handling: actually, omit the steps field entirely by passing steps: [] only if you have real steps from the route response; the save action keeps stored steps when the array is empty.",
    ].join("\n"),
    { expectsAction: "saveSyncResults", dedupeKey: "maps-sync-trips" },
  );
  if (!result.ok) {
    await db
      .update(schema.syncState)
      .set({ lastStatus: "failed", lastMessage: result.error })
      .where(eq(schema.syncState.id, 1));
    return { started: false, message: "Sync could not start. Saved routes are still shown." };
  }
  await db
    .update(schema.syncState)
    .set({ lastStatus: "running", lastMessage: "Refreshing routes from Google Maps." })
    .where(eq(schema.syncState.id, 1));
  return { started: true, message: "Refreshing routes. Times update here when the check finishes." };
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
    description: "Seeds the saved sample home and office trips once, if the trips table is empty.",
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

  syncTrips: defineAction({
    description: "Starts a background refresh of every saved trip's geocodes and live route times through the Google Maps Platform lane.",
    request: z.object({}),
    response: z.object({ started: z.boolean(), message: z.string() }),
    handler: async (ctx) => {
      await ensureSeed(ctx);
      return startSync(ctx);
    },
  }),

  saveSyncResults: defineAction({
    description: "Saves route and geocode results gathered by the sync task; called by the background agent, not the UI.",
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
              ? "Google Maps quota or lookup failed for one trip. Its last verified time is kept and marked."
              : "Routes refreshed from Google Maps."),
        })
        .where(eq(schema.syncState.id, 1));
      ctx.invalidateQueries();
      return { saved };
    },
  }),

  addTrip: defineAction({
    description: "Adds a saved trip from two street addresses; its route is filled in by the next sync.",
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
} satisfies ActionsModule;
