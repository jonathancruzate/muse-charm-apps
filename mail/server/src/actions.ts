// Actions for Mail (Charm App).
//
// getState returns the whole glance model in one call: waiting pickups,
// picked-up pickups, in-transit packages, Informed Delivery mail days,
// and open returns. Each pickup's QR is data-driven: getState resolves
// the row's own stored QR image (inline base64 for the original
// snapshot pickups, a ctx.blobs URL for runtime-added ones) into
// qrImageUrl, so a pickup added at runtime renders its QR with no
// rebuild and no client asset map.
//
// Writes: markPickedUp / markNotPickedUp stamp or clear
// pickups.picked_up_at; addPickup inserts a new pickup with its QR
// image (called by Muse only — there is no on-device add form, and
// the Charm has no camera, scanner, or working file picker);
// createAgentRequest is the "Ask Muse to add a pickup" handoff: it
// inserts the request row first, then fires an instant agent spawn to
// the main chat. If the spawn fails, the unhandled row remains for
// the polling backstop (listAgentRequests), and the handled flag is
// the single dedupe mechanism between the two paths.

import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const pickupOut = z.object({
  id: z.string(),
  pin: z.string(),
  qrImageUrl: z.string().nullable(),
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

const okResponse = z.object({ ok: z.literal(true) });
const addPickupResponse = z.object({ id: z.string() });
const agentRequestOut = z.object({
  id: z.number(),
  kind: z.string(),
  createdAt: z.string(),
});
const listRequestsResponse = z.object({
  requests: z.array(agentRequestOut),
});

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const IMAGE_MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

type PickupRow = typeof schema.pickups.$inferSelect;

async function toPickupOut(
  ctx: { blobs: { getUrl: (key: string) => Promise<string> } },
  row: PickupRow,
) {
  let qrImageUrl: string | null = null;
  if (row.qrImageBlobKey) {
    qrImageUrl = await ctx.blobs.getUrl(row.qrImageBlobKey);
  } else if (row.qrImageData) {
    qrImageUrl = `data:${row.qrImageMime ?? "image/png"};base64,${row.qrImageData}`;
  }
  return {
    id: row.id,
    pin: row.pin,
    qrImageUrl,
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
      "Returns the full mail glance state: waiting pickups (each with its own QR image URL resolved from the row's stored QR data), picked-up pickups, in-transit packages, mail days, and open returns.",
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

      const waitingRows = pickupRows.filter((r) => r.pickedUpAt == null);
      const pickedUpRows = pickupRows
        .filter((r) => r.pickedUpAt != null)
        .sort(
          (a, b) =>
            (b.pickedUpAt?.getTime() ?? 0) - (a.pickedUpAt?.getTime() ?? 0),
        );

      return {
        waiting: await Promise.all(waitingRows.map((r) => toPickupOut(ctx, r))),
        pickedUp: await Promise.all(
          pickedUpRows.map((r) => toPickupOut(ctx, r)),
        ),
        waitingPackages: waitingRows.reduce(
          (sum, r) => sum + r.packageCount,
          0,
        ),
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

  addPickup: defineAction({
    description:
      "Adds one package-room pickup at runtime: PIN, locker/slot locations, package count, delivered time, optional identified contents and reference, plus the pickup QR code as an image (base64). Called by Muse only (there is no on-device add form): when a new delivery notice arrives, or after an Ask Muse handoff. The QR image is stored with the row and served back by getState, so it shows in the detail sheet and full-screen view with no rebuild.",
    request: z.object({
      pin: z.string().trim().min(1).max(20),
      locations: z.string().trim().min(1).max(300),
      packageCount: z.number().int().min(1).max(50).optional(),
      contents: z.string().trim().max(500).optional(),
      contentsRef: z.string().trim().max(300).optional(),
      deliveredAt: z.string().datetime(),
      qrImageBase64: z.string().min(1),
      qrImageMimeType: z.string().optional(),
    }),
    response: addPickupResponse,
    async handler(ctx, args): Promise<z.infer<typeof addPickupResponse>> {
      const mimeType = args.qrImageMimeType ?? "image/png";
      if (!IMAGE_MIME_TYPES.includes(mimeType)) {
        throw new Error("The QR image must be a PNG, JPEG, WebP, or GIF.");
      }
      const raw = args.qrImageBase64.replace(/^data:[^,]*,/, "");
      const bytes = new Uint8Array(Buffer.from(raw, "base64"));
      if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) {
        throw new Error("That QR image is too large to save.");
      }
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select({ id: schema.pickups.id })
        .from(schema.pickups);
      let maxNum = 0;
      for (const row of existing) {
        const m = /^pickup-(\d+)$/.exec(row.id);
        if (m) maxNum = Math.max(maxNum, Number(m[1]));
      }
      const id = `pickup-${maxNum + 1}`;
      const blobKey = `pickup-qr/${id}-${Date.now()}`;
      await ctx.blobs.put(blobKey, bytes, { contentType: mimeType });
      await db.insert(schema.pickups).values({
        id,
        pin: args.pin,
        qrAsset: "",
        qrImageBlobKey: blobKey,
        packageCount: args.packageCount ?? 1,
        contents: args.contents ?? null,
        contentsRef: args.contentsRef ?? null,
        locations: args.locations,
        deliveredAt: new Date(args.deliveredAt),
      });
      ctx.invalidateQueries();
      return { id };
    },
  }),

  createAgentRequest: defineAction({
    description:
      "Records an Ask Muse to add a pickup handoff and fires it instantly: after the durable insert, it spawns an agent task to pull the newest delivery from the live mail sources, add it through addPickup, and confirm to the user in the main chat, then mark the request handled. If the spawn fails, the unhandled row remains for the polling backstop.",
    request: z.object({}),
    response: z.object({ id: z.number() }),
    async handler(ctx): Promise<{ id: number }> {
      const db = ctx.db<typeof schema>();
      const result = await db
        .insert(schema.agentRequests)
        .values({ kind: "add_pickup" })
        .returning({ id: schema.agentRequests.id });
      const inserted = result[0];
      if (!inserted) {
        throw new Error("createAgentRequest: insert returned no rows");
      }
      ctx.invalidateQueries();
      // Instant firing: spawn the pickup task at tap time. The durable
      // row above is inserted first, so if this spawn fails the
      // unhandled row remains and the polling backstop
      // (listAgentRequests) picks it up. The handled flag is the single
      // dedupe mechanism: whichever path opens the conversation first
      // marks the row handled, so the pickup can never double-post.
      const handoffTask = [
        `Ask Muse handoff from Mail (Charm App), request id ${inserted.id}. The user tapped "Ask Muse to add a pickup" in the Mail app. This was fired instantly at tap time; act on it now.`,
        "",
        "What to do, in order:",
        "1. Find the newest package delivery the user is waiting on, from the live sources: the parent Mail space and its underlying package-room delivery notices and postal informed-delivery digests. Identify the newest delivery that is NOT already a waiting pickup in this app (check with this app's getState action): its pickup PIN, locker/slot locations, package count, delivered time, identified contents if known, and its pickup QR code image from the delivery notice.",
        `2. Add it through this app's addPickup action with pin, locations, packageCount, contents and contentsRef when known, deliveredAt as an ISO datetime, and the QR code image as qrImageBase64 plus qrImageMimeType (pass the QR image file with the action's file mechanism if you have it as a file). If no new delivery exists beyond what the app already shows, do not add a duplicate.`,
        "3. Post a short confirmation to the user in the main chat, in your own voice: name the pickup you added (contents or package, PIN, location), or tell them there was no new delivery to add.",
        `4. Only after the pickup is added (or confirmed absent) and the chat confirmation is posted, invoke this app's markAgentRequestHandled action exactly once with { "requestId": ${inserted.id} }. That marks this handoff handled so the polling backstop does not run it again.`,
        "5. If you cannot complete the lookup or the add (for example the sources cannot be reached), do NOT call markAgentRequestHandled: leave the request unhandled so the backstop can retry it.",
        "",
        `- Request id: ${inserted.id}`,
        "- Kind: add_pickup",
      ].join("\n");
      try {
        await ctx.agent.spawnTask(handoffTask, {
          expectsAction: "markAgentRequestHandled",
          dedupeKey: `mail-charm-handoff-${inserted.id}`,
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
    response: listRequestsResponse,
    async handler(ctx): Promise<z.infer<typeof listRequestsResponse>> {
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
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.agentRequests)
        .set({ handled: true })
        .where(eq(schema.agentRequests.id, args.requestId));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),
} satisfies ActionsModule;
