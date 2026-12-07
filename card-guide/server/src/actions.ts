// Actions for Card Guide (Charm App).
//
// A glance app answering "which rewards card should I use?" by
// category and merchant. The guide's data lives in this app's own
// server storage and is seeded once, idempotently, by `seedGuide`
// with the fictional sample data below; `getGuide` (exposed to the
// client as `getState`-style read, here named getGuide) reads it back.
// Replace the sample rows in `seedIfEmpty` with your own cards,
// routings, caps, partners, and misses to make it yours.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc } from "drizzle-orm";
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

export const Actions = {
  seedGuide: defineAction({
    description:
      "Seeds the Card Guide sample data once, if empty, and returns the full guide.",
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
} satisfies ActionsModule;
