// Actions for Passes (Charm App): a saved wallet of QR passes.
//
// Passes are user-owned state: they are added by Muse through the
// `addPass` action (e.g. when a movie ticket confirmation arrives, or
// when the user sends the pass details in chat after tapping Ask
// Muse), stored in the `passes` table, and survive reloads. There
// is no on-device add form: the Charm WebView's image picker does
// not function, so the "Ask Muse to add a pass" button records a
// durable handoff through `createAgentRequest` instead. A pass's QR
// is either a text payload the client renders into a QR code, or an
// uploaded QR image kept in ctx.blobs with only its key on the row.
//
// The handoff follows the fleet's Continue with Muse pattern:
// `createAgentRequest` inserts the request row first, then fires an
// instant agent spawn to the main chat to open the pass-details
// conversation. If the spawn fails, the unhandled row remains for
// the polling backstop (`listAgentRequests`), and the handled flag
// is the single dedupe mechanism between the two paths.

import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";

const passShape = z.object({
  id: z.number(),
  title: z.string(),
  venue: z.string().nullable(),
  detail: z.string().nullable(),
  eventAt: z.string().nullable(),
  qrPayload: z.string().nullable(),
  qrImageUrl: z.string().nullable(),
  usedAt: z.string().nullable(),
  createdAt: z.string(),
});

type PassOut = z.infer<typeof passShape>;

const listResponse = z.object({ passes: z.array(passShape) });
const addResponse = z.object({ id: z.number() });
const okResponse = z.object({ ok: z.literal(true) });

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

export const Actions = {
  listPasses: defineAction({
    description:
      "Lists every saved pass, soonest event first (undated passes last), with used and past passes included for the client to dim.",
    request: z.object({}),
    response: listResponse,
    async handler(ctx): Promise<z.infer<typeof listResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.passes)
        .orderBy(asc(schema.passes.id));
      const passes: PassOut[] = [];
      for (const row of rows) {
        passes.push({
          id: row.id,
          title: row.title,
          venue: row.venue,
          detail: row.detail,
          eventAt: row.eventAt ? row.eventAt.toISOString() : null,
          qrPayload: row.qrPayload,
          qrImageUrl: row.qrImageBlobKey
            ? await ctx.blobs.getUrl(row.qrImageBlobKey)
            : null,
          usedAt: row.usedAt ? row.usedAt.toISOString() : null,
          createdAt: row.createdAt.toISOString(),
        });
      }
      return { passes };
    },
  }),

  addPass: defineAction({
    description:
      "Adds one pass to the wallet: title, optional venue, date/time and detail line, plus its QR as a text payload to render or an uploaded QR image (base64). Called by Muse only (there is no on-device add form): when a ticket confirmation arrives, or when the user provides the pass details in chat after an Ask Muse handoff.",
    request: z.object({
      title: z.string().trim().min(1).max(120),
      venue: z.string().trim().max(120).optional(),
      detail: z.string().trim().max(200).optional(),
      eventAt: z.string().datetime().optional(),
      qrPayload: z.string().trim().min(1).max(4000).optional(),
      qrImageBase64: z.string().min(1).optional(),
      qrImageMimeType: z.string().optional(),
    }),
    response: addResponse,
    async handler(ctx, args): Promise<z.infer<typeof addResponse>> {
      if (!args.qrPayload && !args.qrImageBase64) {
        throw new Error("A pass needs a QR code: paste its text or add its image.");
      }
      let blobKey: string | null = null;
      if (args.qrImageBase64) {
        const mimeType = args.qrImageMimeType ?? "image/png";
        if (!IMAGE_MIME_TYPES.includes(mimeType)) {
          throw new Error("The QR image must be a PNG, JPEG, WebP, or GIF.");
        }
        const raw = args.qrImageBase64.replace(/^data:[^,]*,/, "");
        const bytes = new Uint8Array(Buffer.from(raw, "base64"));
        if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) {
          throw new Error("That QR image is too large to save.");
        }
        blobKey = `pass-qr/${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 10)}`;
        await ctx.blobs.put(blobKey, bytes, { contentType: mimeType });
      }
      const db = ctx.db<typeof schema>();
      const result = await db
        .insert(schema.passes)
        .values({
          title: args.title,
          venue: args.venue ?? null,
          detail: args.detail ?? null,
          eventAt: args.eventAt ? new Date(args.eventAt) : null,
          qrPayload: args.qrPayload ?? null,
          qrImageBlobKey: blobKey,
        })
        .returning({ id: schema.passes.id });
      const inserted = result[0];
      if (!inserted) {
        throw new Error("addPass: insert returned no rows");
      }
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  markPassUsed: defineAction({
    description: "Marks one pass as used so it dims and drops below upcoming passes.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.passes)
        .set({ usedAt: new Date() })
        .where(eq(schema.passes.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  markPassUnused: defineAction({
    description: "Moves a used pass back to upcoming.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.passes)
        .set({ usedAt: null })
        .where(eq(schema.passes.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  deletePass: defineAction({
    description: "Deletes one pass and its stored QR image, if it has one.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select({ qrImageBlobKey: schema.passes.qrImageBlobKey })
        .from(schema.passes)
        .where(eq(schema.passes.id, args.id));
      const row = rows[0];
      if (row?.qrImageBlobKey) {
        await ctx.blobs.delete(row.qrImageBlobKey);
      }
      await db.delete(schema.passes).where(eq(schema.passes.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  createAgentRequest: defineAction({
    description:
      "Records an Ask Muse to add a pass handoff and fires it instantly: after the durable insert, it spawns an agent task to open a conversation in the main chat asking the user for the pass details, then mark the request handled. If the spawn fails, the unhandled row remains for the polling backstop.",
    request: z.object({}),
    response: addResponse,
    async handler(ctx): Promise<z.infer<typeof addResponse>> {
      const db = ctx.db<typeof schema>();
      const result = await db
        .insert(schema.agentRequests)
        .values({ kind: "add_pass" })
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
        `Ask Muse handoff from Passes (Charm App), request id ${inserted.id}. The user tapped "Ask Muse to add a pass" in the Passes app. This was fired instantly at tap time; act on it now.`,
        "",
        "What to do, in order:",
        "1. Open a conversation with the user in their main chat immediately: post a message to the user in the main chat, in your own voice, asking them for the pass details: the title, the venue, the date and time, the seat or detail line, and the QR code itself, either as the payload text or as a photo or screenshot of the QR code sent here in chat, where image upload works (the Charm's on-device image picker does not).",
        `2. Only after that message has actually been posted, invoke this app's markAgentRequestHandled action (artifact slug: passes-charm-app) exactly once with { "requestId": ${inserted.id} }. That marks this handoff handled so the polling backstop does not post it again.`,
        "3. If you cannot post the message (for example the main chat cannot be reached), do NOT call markAgentRequestHandled: leave the request unhandled so the backstop can retry it.",
        "4. When the user replies in the main chat with the pass details, add the pass by invoking this app's addPass action (artifact slug: passes-charm-app) with the title, venue, eventAt (ISO datetime), detail, and the QR as qrPayload text, or as qrImageBase64 plus qrImageMimeType when he sent a QR image and no payload text can be read from it. Then confirm in the main chat that the pass was added.",
        "",
        `- Request id: ${inserted.id}`,
        "- Kind: add_pass",
      ].join("\n");
      try {
        await ctx.agent.spawnTask(handoffTask, {
          expectsAction: "markAgentRequestHandled",
          dedupeKey: `passes-charm-handoff-${inserted.id}`,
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
