// Drizzle schema for Card Guide (Charm App).
// One meta row, merchant routings (locations), category routings,
// quarterly caps, transfer-partner rows, recent misses, and wallet cards.

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const guideMeta = sqliteTable("guide_meta", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  dataAsOf: text("data_as_of").notNull(),
  periodLabel: text("period_label").notNull(),
  missedTotal: text("missed_total").notNull(),
  footerText: text("footer_text").notNull(),
});

export const locations = sqliteTable("locations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sort: integer("sort").notNull(),
  merchant: text("merchant").notNull(),
  tag: text("tag"),
  spendLabel: text("spend_label").notNull(),
  actionPrefix: text("action_prefix").notNull(),
  cardRef: text("card_ref").notNull(),
  pct: text("pct").notNull(),
  pctLabel: text("pct_label").notNull(),
  pctTone: text("pct_tone", {
    enum: ["accent", "success", "destructive", "neutral"],
  }).notNull(),
  hero: integer("hero").notNull().default(0),
});

export const categories = sqliteTable("categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sort: integer("sort").notNull(),
  name: text("name").notNull(),
  tag: text("tag"),
  meta: text("meta"),
  cardRef: text("card_ref").notNull(),
  cardSuffix: text("card_suffix"),
  pct: text("pct").notNull(),
  pctLabel: text("pct_label").notNull(),
  pctTone: text("pct_tone", {
    enum: ["accent", "success", "destructive", "neutral"],
  }).notNull(),
});

export const caps = sqliteTable("caps", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sort: integer("sort").notNull(),
  title: text("title").notNull(),
  usedLabel: text("used_label").notNull(),
  capLabel: text("cap_label").notNull(),
  pctUsed: integer("pct_used").notNull(),
  usedText: text("used_text").notNull(),
  leftText: text("left_text").notNull(),
  hasBar: integer("has_bar").notNull().default(1),
});

export const partners = sqliteTable("partners", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sort: integer("sort").notNull(),
  name: text("name").notNull(),
  tag: text("tag"),
  tagTone: text("tag_tone", {
    enum: ["accent", "success", "destructive", "neutral"],
  }).notNull(),
  meta: text("meta").notNull(),
  valueLabel: text("value_label").notNull(),
  valueSub: text("value_sub").notNull(),
  valueTone: text("value_tone", {
    enum: ["accent", "success", "destructive", "neutral"],
  }).notNull(),
});

export const misses = sqliteTable("misses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sort: integer("sort").notNull(),
  label: text("label").notNull(),
  amountLabel: text("amount_label").notNull(),
});

// The Ask Muse outbox: one row per tap of the "Ask Muse to
// update guide" button, inserted before the instant agent spawn
// fires so the request is never lost. `kind` marks the request
// type ("update_guide"); `handled` is the single dedupe flag
// between the instant spawn and the polling backstop.
export const agentRequests = sqliteTable("agent_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(),
  handled: integer("handled", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const walletCards = sqliteTable("wallet_cards", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sort: integer("sort").notNull(),
  name: text("name").notNull(),
  last4: text("last4").notNull(),
  spendLabel: text("spend_label").notNull(),
  txCount: integer("tx_count").notNull(),
  role: text("role").notNull(),
});
