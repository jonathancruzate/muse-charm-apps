// Actions for Mail (Charm App).
//
// getState returns the whole glance model in one call: waiting pickups,
// picked-up pickups, in-transit packages, Informed Delivery mail days,
// and open returns. markPickedUp / markNotPickedUp are the only writes:
// they stamp or clear pickups.picked_up_at, and the client refetches
// getState so the hero count, waiting list, and Picked up section all
// move together.

import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const pickupOut = z.object({
  id: z.string(),
  pin: z.string(),
  qrAsset: z.string(),
  packageCount: z.number(),
  contents: z.string().nullable(),
  contentsRef: z.string().nullable(),
  locations: z.string(),
  deliveredAt: z.string(),
  pickedUpAt: z.string().nullable(),
});

const stateResponse = z.object({
  waiting: z.array(pickupOut),
  pickedUp: z.array(pickupOut),
  waitingPackages: z.number(),
  transit: z.array(
    z.object({
      id: z.string(),
      carrier: z.string(),
      merchant: z.string().nullable(),
      description: z.string().nullable(),
      statusText: z.string().nullable(),
      estimatedDelivery: z.string().nullable(),
      currentLocation: z.string().nullable(),
    }),
  ),
  mailDays: z.array(
    z.object({
      id: z.string(),
      digestDate: z.string(),
      mailpieceCount: z.number(),
      packageCount: z.number(),
      senders: z.string().nullable(),
    }),
  ),
  returns: z.array(
    z.object({
      id: z.string(),
      merchant: z.string(),
      item: z.string(),
      refund: z.string().nullable(),
      carrier: z.string().nullable(),
      dropoff: z.string().nullable(),
      deadline: z.string().nullable(),
      status: z.string(),
      note: z.string().nullable(),
    }),
  ),
});

type StateResponse = z.infer<typeof stateResponse>;

function toPickupOut(row: typeof schema.pickups.$inferSelect) {
  return {
    id: row.id,
    pin: row.pin,
    qrAsset: row.qrAsset,
    packageCount: row.packageCount,
    contents: row.contents,
    contentsRef: row.contentsRef,
    locations: row.locations,
    deliveredAt: row.deliveredAt.toISOString(),
    pickedUpAt: row.pickedUpAt ? row.pickedUpAt.toISOString() : null,
  };
}

export const Actions = {
  getState: defineAction({
    description:
      "Returns the full mail glance state: waiting pickups, picked-up pickups, in-transit packages, mail days, and open returns.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx): Promise<StateResponse> {
      const db = ctx.db<typeof schema>();
      const pickupRows = await db
        .select()
        .from(schema.pickups)
        .orderBy(desc(schema.pickups.deliveredAt));
      const transitRows = await db
        .select()
        .from(schema.transitPackages)
        .orderBy(asc(schema.transitPackages.sortOrder));
      const mailDayRows = await db
        .select()
        .from(schema.mailDays)
        .orderBy(desc(schema.mailDays.digestDate));
      const returnRows = await db
        .select()
        .from(schema.returns)
        .orderBy(asc(schema.returns.sortOrder));

      const waiting = pickupRows.filter((r) => r.pickedUpAt == null);
      const pickedUp = pickupRows
        .filter((r) => r.pickedUpAt != null)
        .sort(
          (a, b) =>
            (b.pickedUpAt?.getTime() ?? 0) - (a.pickedUpAt?.getTime() ?? 0),
        );

      return {
        waiting: waiting.map(toPickupOut),
        pickedUp: pickedUp.map(toPickupOut),
        waitingPackages: waiting.reduce((sum, r) => sum + r.packageCount, 0),
        transit: transitRows.map((r) => ({
          id: r.id,
          carrier: r.carrier,
          merchant: r.merchant,
          description: r.description,
          statusText: r.statusText,
          estimatedDelivery: r.estimatedDelivery,
          currentLocation: r.currentLocation,
        })),
        mailDays: mailDayRows.map((r) => ({
          id: r.id,
          digestDate: r.digestDate,
          mailpieceCount: r.mailpieceCount,
          packageCount: r.packageCount,
          senders: r.senders,
        })),
        returns: returnRows.map((r) => ({
          id: r.id,
          merchant: r.merchant,
          item: r.item,
          refund: r.refund,
          carrier: r.carrier,
          dropoff: r.dropoff,
          deadline: r.deadline,
          status: r.status,
          note: r.note,
        })),
      };
    },
  }),

  markPickedUp: defineAction({
    description:
      "Marks one waiting pickup as picked up now, recording the pickup timestamp.",
    request: z.object({ pickupId: z.string().min(1) }),
    response: z.object({ ok: z.literal(true), pickedUpAt: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const updated = await db
        .update(schema.pickups)
        .set({ pickedUpAt: now })
        .where(eq(schema.pickups.id, args.pickupId))
        .returning({ id: schema.pickups.id });
      if (updated.length === 0) {
        throw new Error(`markPickedUp: no pickup with id ${args.pickupId}`);
      }
      ctx.invalidateQueries();
      return { ok: true as const, pickedUpAt: now.toISOString() };
    },
  }),

  markNotPickedUp: defineAction({
    description:
      "Undoes a picked-up mark, returning the pickup to the waiting list.",
    request: z.object({ pickupId: z.string().min(1) }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const updated = await db
        .update(schema.pickups)
        .set({ pickedUpAt: null })
        .where(eq(schema.pickups.id, args.pickupId))
        .returning({ id: schema.pickups.id });
      if (updated.length === 0) {
        throw new Error(`markNotPickedUp: no pickup with id ${args.pickupId}`);
      }
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),
} satisfies ActionsModule;
