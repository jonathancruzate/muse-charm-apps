// Actions for Passes (Charm App): a saved wallet of QR passes.
//
// Passes are user-owned state: they are added through the app's add
// flow or programmatically by Muse through the same `addPass`
// action (e.g. when a movie ticket confirmation arrives), stored in
// the `passes` table, and survive reloads. A pass's QR is either a
// text payload the client renders into a QR code, or an uploaded QR
// image kept in ctx.blobs with only its key on the row.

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
      "Adds one pass to the wallet: title, optional venue, date/time and detail line, plus its QR as a text payload to render or an uploaded QR image (base64). Used by the in-app add flow and by Muse when a ticket confirmation arrives.",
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
} satisfies ActionsModule;
