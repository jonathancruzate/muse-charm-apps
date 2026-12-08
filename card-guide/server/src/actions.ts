// Actions for Card Guide (Charm App).
//
// The guide's data lives in this artifact's own server storage,
// seeded once (idempotently) with the fictional sample dataset in
// seedIfEmpty below; `getGuide` reads it back and `seedGuide`
// performs the first seed. Replace the sample dataset with your own
// cards to make it yours.
//
// The guide is a snapshot, so the app carries an update path: the
// "Ask Muse to update guide" pill records a durable handoff
// through `createAgentRequest` (insert-first, then an instant
// `ctx.agent.spawnTask` to the main chat; the unhandled row is the
// polling backstop's pickup via `listAgentRequests`, and the
// handled flag is the single dedupe mechanism). The spawned agent
// refreshes the data from the parent Card Rewards space and the
// spend sources behind it and writes it back through
// `updateGuide`, which replaces the whole dataset in one call.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";

const tone = z.enum(["accent", "success", "destructive", "neutral"]);

const guideResponse = z.object({
  seeded: z.boolean(),
  meta: z
    .object({
      dataAsOf: z.string(),
      periodLabel: z.string(),
      missedTotal: z.string(),
      footerText: z.string(),
    })
    .nullable(),
  locations: z.array(
    z.object({
      id: z.number(),
      merchant: z.string(),
      tag: z.string().nullable(),
      spendLabel: z.string(),
      actionPrefix: z.string(),
      cardRef: z.string(),
      pct: z.string(),
      pctLabel: z.string(),
      pctTone: tone,
      hero: z.boolean(),
    }),
  ),
  categories: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      tag: z.string().nullable(),
      meta: z.string().nullable(),
      cardRef: z.string(),
      cardSuffix: z.string().nullable(),
      pct: z.string(),
      pctLabel: z.string(),
      pctTone: tone,
    }),
  ),
  caps: z.array(
    z.object({
      id: z.number(),
      title: z.string(),
      usedLabel: z.string(),
      capLabel: z.string(),
      pctUsed: z.number(),
      usedText: z.string(),
      leftText: z.string(),
      hasBar: z.boolean(),
    }),
  ),
  partners: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      tag: z.string().nullable(),
      tagTone: tone,
      meta: z.string(),
      valueLabel: z.string(),
      valueSub: z.string(),
      valueTone: tone,
    }),
  ),
  misses: z.array(
    z.object({
      id: z.number(),
      label: z.string(),
      amountLabel: z.string(),
    }),
  ),
  walletCards: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      last4: z.string(),
      spendLabel: z.string(),
      txCount: z.number(),
      role: z.string(),
    }),
  ),
});

type GuideResponse = z.infer<typeof guideResponse>;

const idResponse = z.object({ id: z.number() });
const okResponse = z.object({ ok: z.literal(true) });

const agentRequestOut = z.object({
  id: z.number(),
  kind: z.string(),
  createdAt: z.string(),
});

const listRequestsResponse = z.object({
  requests: z.array(agentRequestOut),
});

// The full replacement dataset for `updateGuide`: the same shapes
// `getGuide` returns, minus ids (stored order is array order).
const updateGuideRequest = z.object({
  meta: z.object({
    dataAsOf: z.string().trim().min(1).max(80),
    periodLabel: z.string().trim().min(1).max(160),
    missedTotal: z.string().trim().min(1).max(40),
  }),
  locations: z
    .array(
      z.object({
        merchant: z.string().trim().min(1).max(120),
        tag: z.string().trim().max(80).nullable().optional(),
        spendLabel: z.string().trim().min(1).max(120),
        actionPrefix: z.string().trim().max(40).optional(),
        cardRef: z.string().trim().min(1).max(160),
        pct: z.string().trim().min(1).max(20),
        pctLabel: z.string().trim().min(1).max(120),
        pctTone: tone,
        hero: z.boolean().optional(),
      }),
    )
    .max(50),
  categories: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        tag: z.string().trim().max(40).nullable().optional(),
        cardRef: z.string().trim().min(1).max(160),
        cardSuffix: z.string().trim().max(40).nullable().optional(),
        pct: z.string().trim().min(1).max(20),
        pctLabel: z.string().trim().min(1).max(120),
        pctTone: tone,
      }),
    )
    .max(20),
  caps: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        usedLabel: z.string().trim().min(1).max(40),
        capLabel: z.string().trim().min(1).max(40),
        pctUsed: z.number().int().min(0).max(100),
        usedText: z.string().trim().min(1).max(80),
        leftText: z.string().trim().min(1).max(160),
        hasBar: z.boolean().optional(),
      }),
    )
    .max(20),
  partners: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        tag: z.string().trim().max(80).nullable().optional(),
        tagTone: tone,
        meta: z.string().trim().min(1).max(200),
        valueLabel: z.string().trim().min(1).max(60),
        valueSub: z.string().trim().min(1).max(60),
        valueTone: tone,
      }),
    )
    .max(20),
  misses: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(160),
        amountLabel: z.string().trim().min(1).max(60),
      }),
    )
    .max(20),
  walletCards: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        last4: z.string().trim().min(1).max(12),
        spendLabel: z.string().trim().min(1).max(40),
        txCount: z.number().int().min(0),
        role: z.string().trim().min(1).max(400),
      }),
    )
    .max(20),
});

type UpdateGuideRequest = z.infer<typeof updateGuideRequest>;

async function readGuide(ctx: Ctx): Promise<GuideResponse> {
  const db = ctx.db<typeof schema>();
  const [metaRows, locationRows, categoryRows, capRows, partnerRows, missRows, cardRows] =
    await Promise.all([
      db.select().from(schema.guideMeta).limit(1),
      db.select().from(schema.locations).orderBy(asc(schema.locations.sort)),
      db.select().from(schema.categories).orderBy(asc(schema.categories.sort)),
      db.select().from(schema.caps).orderBy(asc(schema.caps.sort)),
      db.select().from(schema.partners).orderBy(asc(schema.partners.sort)),
      db.select().from(schema.misses).orderBy(asc(schema.misses.sort)),
      db.select().from(schema.walletCards).orderBy(asc(schema.walletCards.sort)),
    ]);
  const meta = metaRows[0];
  return {
    seeded: meta != null,
    meta: meta
      ? {
          dataAsOf: meta.dataAsOf,
          periodLabel: meta.periodLabel,
          missedTotal: meta.missedTotal,
          footerText: "",
        }
      : null,
    locations: locationRows.map((r) => ({
      id: r.id,
      merchant: r.merchant,
      tag: r.tag,
      spendLabel: r.spendLabel,
      actionPrefix: r.actionPrefix,
      cardRef: r.cardRef,
      pct: r.pct,
      pctLabel: r.pctLabel,
      pctTone: r.pctTone,
      hero: r.hero === 1,
    })),
    categories: categoryRows.map((r) => ({
      id: r.id,
      name: r.name,
      tag: r.tag,
      meta: null,
      cardRef: r.cardRef,
      cardSuffix: r.cardSuffix,
      pct: r.pct,
      pctLabel: r.pctLabel,
      pctTone: r.pctTone,
    })),
    caps: capRows.map((r) => ({
      id: r.id,
      title: r.title,
      usedLabel: r.usedLabel,
      capLabel: r.capLabel,
      pctUsed: r.pctUsed,
      usedText: r.usedText,
      leftText: r.leftText,
      hasBar: r.hasBar === 1,
    })),
    partners: partnerRows.map((r) => ({
      id: r.id,
      name: r.name,
      tag: r.tag,
      tagTone: r.tagTone,
      meta: r.meta,
      valueLabel: r.valueLabel,
      valueSub: r.valueSub,
      valueTone: r.valueTone,
    })),
    misses: missRows.map((r) => ({
      id: r.id,
      label: r.label,
      amountLabel: r.amountLabel,
    })),
    walletCards: cardRows.map((r) => ({
      id: r.id,
      name: r.name,
      last4: r.last4,
      spendLabel: r.spendLabel,
      txCount: r.txCount,
      role: r.role,
    })),
  };
}

async function seedIfEmpty(ctx: Ctx): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const existing = await db.select().from(schema.guideMeta).limit(1);
  if (existing.length > 0) return false;

  await db.insert(schema.guideMeta).values({
    dataAsOf: "Jan 1, 2026",
    periodLabel: "Trailing 90 days (sample period)",
    missedTotal: "$8.00",
    footerText: "",
  });

  await db.insert(schema.locations).values([
    { sort: 1, merchant: "Sample Grocery Store", tag: "Groceries", spendLabel: "$900 in 90 days", actionPrefix: "Use", cardRef: "Sample Freedom Card \u20261234", pct: "5%", pctLabel: "5x points on groceries", pctTone: "success", hero: 1 },
    { sort: 2, merchant: "Sample Travel Site", tag: null, spendLabel: "$1,200 in 90 days", actionPrefix: "Use", cardRef: "Sample Travel Card \u20265678", pct: "6%", pctLabel: "3x points at 2c per point", pctTone: "accent", hero: 0 },
    { sort: 3, merchant: "Sample Online Store", tag: null, spendLabel: "$500 in 90 days", actionPrefix: "Use", cardRef: "Sample Store Card \u20267890", pct: "5%", pctLabel: "back at Sample Online Store", pctTone: "success", hero: 0 },
    { sort: 4, merchant: "Sample Coffee Shop", tag: null, spendLabel: "$200 in 90 days", actionPrefix: "Use", cardRef: "Sample Everyday Card \u20263456", pct: "3%", pctLabel: "3x points", pctTone: "accent", hero: 0 },
    { sort: 5, merchant: "Sample Pharmacy", tag: null, spendLabel: "$300 in 90 days", actionPrefix: "Use", cardRef: "Sample Everyday Card \u20263456", pct: "3%", pctLabel: "3x points", pctTone: "accent", hero: 0 },
  ]);

  await db.insert(schema.categories).values([
    { sort: 1, name: "Groceries", tag: "Sample quarter", meta: null, cardRef: "Sample Freedom Card \u20261234", cardSuffix: null, pct: "5%", pctLabel: "5x points, within shared $1,500 cap", pctTone: "success" },
    { sort: 2, name: "Dining", tag: "Sample quarter", meta: null, cardRef: "Sample Cashback Card \u20269012", cardSuffix: null, pct: "5%", pctLabel: "5% back on dining", pctTone: "success" },
    { sort: 3, name: "Entertainment", tag: "Sample quarter", meta: null, cardRef: "Sample Cashback Card \u20269012", cardSuffix: null, pct: "4%", pctLabel: "4% back on entertainment", pctTone: "success" },
    { sort: 4, name: "Utilities", tag: "Sample quarter", meta: null, cardRef: "Sample Everyday Card \u20263456", cardSuffix: null, pct: "3%", pctLabel: "3x points on utilities", pctTone: "success" },
    { sort: 5, name: "Everything else", tag: null, meta: null, cardRef: "Sample Everyday Card \u20263456", cardSuffix: null, pct: "2%", pctLabel: "2x points everywhere else", pctTone: "accent" },
  ]);

  await db.insert(schema.caps).values([
    { sort: 1, title: "Sample Freedom Card \u2014 shared 5x cap \u00b7 groceries", usedLabel: "$0", capLabel: "$1,500", pctUsed: 0, usedText: "0% used", leftText: "$1,500 left at 5x this quarter", hasBar: 1 },
    { sort: 2, title: "Sample Cashback Card \u2014 5% dining & entertainment", usedLabel: "$300", capLabel: "$1,500", pctUsed: 20, usedText: "20% used", leftText: "$1,200 left at 5% this quarter", hasBar: 1 },
  ]);

  await db.insert(schema.partners).values([
    { sort: 1, name: "Sample Hotel Partner", tag: "Main anchor", tagTone: "success", meta: "10,000 points \u00b7 sample balance", valueLabel: "2.0c", valueSub: "per point", valueTone: "success" },
    { sort: 2, name: "Sample Airline Partner", tag: "Secondary", tagTone: "neutral", meta: "5,000 points \u00b7 sample balance", valueLabel: "1.5c", valueSub: "per point", valueTone: "accent" },
    { sort: 3, name: "Sample Transfer Partner", tag: "Avoid", tagTone: "destructive", meta: "1,000 points \u00b7 expires Jan 1, 2027", valueLabel: "<1c", valueSub: "per point", valueTone: "destructive" },
  ]);

  await db.insert(schema.misses).values([
    { sort: 1, label: "Groceries", amountLabel: "$5.00 missed" },
    { sort: 2, label: "Dining", amountLabel: "$3.00 missed" },
  ]);

  await db.insert(schema.walletCards).values([
    { sort: 1, name: "Sample Freedom Card", last4: "\u20261234", spendLabel: "$500", txCount: 10, role: "Groceries \u2014 5x, shared quarterly cap" },
    { sort: 2, name: "Sample Travel Card", last4: "\u20265678", spendLabel: "$1,000", txCount: 20, role: "Travel \u2014 3x points" },
    { sort: 3, name: "Sample Cashback Card", last4: "\u20269012", spendLabel: "$400", txCount: 10, role: "Dining & entertainment \u2014 5% / 4% back" },
    { sort: 4, name: "Sample Everyday Card", last4: "\u20263456", spendLabel: "$800", txCount: 25, role: "Everyday fallback \u2014 2x points" },
    { sort: 5, name: "Sample Store Card", last4: "\u20267890", spendLabel: "$300", txCount: 8, role: "Sample Online Store \u2014 5% back" },
  ]);

  return true;
}

async function replaceGuide(ctx: Ctx, data: UpdateGuideRequest): Promise<void> {
  const db = ctx.db<typeof schema>();
  await db.delete(schema.guideMeta);
  await db.delete(schema.locations);
  await db.delete(schema.categories);
  await db.delete(schema.caps);
  await db.delete(schema.partners);
  await db.delete(schema.misses);
  await db.delete(schema.walletCards);

  await db.insert(schema.guideMeta).values({
    dataAsOf: data.meta.dataAsOf,
    periodLabel: data.meta.periodLabel,
    missedTotal: data.meta.missedTotal,
    footerText: "",
  });

  if (data.locations.length > 0) {
    await db.insert(schema.locations).values(
      data.locations.map((loc, i) => ({
        sort: i + 1,
        merchant: loc.merchant,
        tag: loc.tag ?? null,
        spendLabel: loc.spendLabel,
        actionPrefix: loc.actionPrefix ?? "Use",
        cardRef: loc.cardRef,
        pct: loc.pct,
        pctLabel: loc.pctLabel,
        pctTone: loc.pctTone,
        hero: loc.hero ? 1 : 0,
      })),
    );
  }

  if (data.categories.length > 0) {
    await db.insert(schema.categories).values(
      data.categories.map((cat, i) => ({
        sort: i + 1,
        name: cat.name,
        tag: cat.tag ?? null,
        meta: null,
        cardRef: cat.cardRef,
        cardSuffix: cat.cardSuffix ?? null,
        pct: cat.pct,
        pctLabel: cat.pctLabel,
        pctTone: cat.pctTone,
      })),
    );
  }

  if (data.caps.length > 0) {
    await db.insert(schema.caps).values(
      data.caps.map((cap, i) => ({
        sort: i + 1,
        title: cap.title,
        usedLabel: cap.usedLabel,
        capLabel: cap.capLabel,
        pctUsed: cap.pctUsed,
        usedText: cap.usedText,
        leftText: cap.leftText,
        hasBar: cap.hasBar === false ? 0 : 1,
      })),
    );
  }

  if (data.partners.length > 0) {
    await db.insert(schema.partners).values(
      data.partners.map((partner, i) => ({
        sort: i + 1,
        name: partner.name,
        tag: partner.tag ?? null,
        tagTone: partner.tagTone,
        meta: partner.meta,
        valueLabel: partner.valueLabel,
        valueSub: partner.valueSub,
        valueTone: partner.valueTone,
      })),
    );
  }

  if (data.misses.length > 0) {
    await db.insert(schema.misses).values(
      data.misses.map((miss, i) => ({
        sort: i + 1,
        label: miss.label,
        amountLabel: miss.amountLabel,
      })),
    );
  }

  if (data.walletCards.length > 0) {
    await db.insert(schema.walletCards).values(
      data.walletCards.map((card, i) => ({
        sort: i + 1,
        name: card.name,
        last4: card.last4,
        spendLabel: card.spendLabel,
        txCount: card.txCount,
        role: card.role,
      })),
    );
  }
}

export const Actions = {
  seedGuide: defineAction({
    description:
      "Seeds the Card Guide data once, if empty, from the fictional sample dataset, and returns the full guide.",
    request: z.object({}),
    response: guideResponse,
    async handler(ctx): Promise<GuideResponse> {
      const inserted = await seedIfEmpty(ctx);
      if (inserted) ctx.invalidateQueries();
      return readGuide(ctx);
    },
  }),

  getGuide: defineAction({
    description: "Returns the full Card Guide data from this app's server storage.",
    request: z.object({}),
    response: guideResponse,
    async handler(ctx): Promise<GuideResponse> {
      return readGuide(ctx);
    },
  }),

  updateGuide: defineAction({
    description:
      "Replaces the entire Card Guide dataset (meta as-of/period labels, locations, categories, caps, partners, misses, and wallet cards) in one call and returns the stored guide. Called by Muse when refreshing the guide, e.g. after an Ask Muse to update guide handoff.",
    request: updateGuideRequest,
    response: guideResponse,
    async handler(ctx, args): Promise<GuideResponse> {
      await replaceGuide(ctx, args);
      ctx.invalidateQueries();
      return readGuide(ctx);
    },
  }),

  createAgentRequest: defineAction({
    description:
      "Records an Ask Muse to update guide handoff and fires it instantly: after the durable insert, it spawns an agent task that refreshes the guide from the parent Card Rewards space and the spend sources behind it, writes it through updateGuide, confirms the new as-of date in the main chat, and marks the request handled. If the spawn fails, the unhandled row remains for the polling backstop.",
    request: z.object({}),
    response: idResponse,
    async handler(ctx): Promise<z.infer<typeof idResponse>> {
      const db = ctx.db<typeof schema>();
      const metaRows = await db.select().from(schema.guideMeta).limit(1);
      const currentAsOf = metaRows[0]?.dataAsOf ?? "unknown";
      const result = await db
        .insert(schema.agentRequests)
        .values({ kind: "update_guide" })
        .returning({ id: schema.agentRequests.id });
      const inserted = result[0];
      if (!inserted) {
        throw new Error("createAgentRequest: insert returned no rows");
      }
      ctx.invalidateQueries();
      // Instant firing: spawn the refresh task at tap time. The
      // durable row above is inserted first, so if this spawn fails
      // the unhandled row remains and the polling backstop
      // (listAgentRequests) picks it up. The handled flag is the
      // single dedupe mechanism: whichever path completes the
      // refresh first marks the row handled, and the other path
      // then sees no unhandled row.
      const handoffTask = [
        `Ask Muse handoff from Card Guide (Charm App), request id ${inserted.id}. The user tapped "Ask Muse to update guide" in the Card Guide app. This was fired instantly at tap time; act on it now.`,
        "",
        "What to do, in order:",
        "1. Refresh the guide data: read the parent Card Rewards space's current data through its published actions, together with the spend sources behind it (trailing-90-day card spend, merchant routings, quarterly cap usage, partner balances, and recent misses), the same sources the Card Rewards refresh uses. Do not invent values: every figure in the refreshed dataset comes from those sources.",
        `2. Write the refreshed dataset into this app through its updateGuide action in one call: meta (dataAsOf, periodLabel, missedTotal), locations, categories, caps, partners, misses, and walletCards, in display order.`,
        "3. Post a short confirmation to the user in the main chat, in your own voice, saying the Card Guide was updated and naming the new data-as-of date from the refreshed meta.",
        `4. Only after the updateGuide write has succeeded and the confirmation has actually been posted, invoke this app's markAgentRequestHandled action exactly once with { "requestId": ${inserted.id} }. That marks this handoff handled so the polling backstop does not run it again.`,
        "5. If the refresh or the confirmation cannot be completed (for example a source is unreachable), do NOT call markAgentRequestHandled: leave the request unhandled so the backstop can retry it.",
        "",
        `- Request id: ${inserted.id}`,
        "- Kind: update_guide",
        `- Guide data as of before this request: ${currentAsOf}`,
      ].join("\n");
      try {
        await ctx.agent.spawnTask(handoffTask, {
          expectsAction: "markAgentRequestHandled",
          dedupeKey: `card-guide-charm-handoff-${inserted.id}`,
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
