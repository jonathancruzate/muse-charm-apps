# Card Guide (Charm App)

A Muse Charm glance app that answers one question at the register:
**which rewards card should I use?**

Open it and the top of the screen is the answer, by category:
Groceries, Dining, Entertainment, and Everything else, each with the
card to use and its effective earn rate. Below the glance it carries
the full picture:

- **Categories**: every category routing, with the winning card and rate.
- **Top places**: merchant-level routings for the places you spend at
  most, with trailing spend and the winning card for each.
- **Quarterly caps**: rotating-category caps with how much is used,
  how much is left, and a progress bar.
- **Your cards / All cards**: the wallet at a glance, each card's role,
  trailing spend, and transaction count.
- **Partner upside**: transfer partners, what a point is worth with
  each, and sample point balances, including partners to avoid.
- **Recent misses**: places where a non-optimal card was used and how
  much value was missed, so the routing sticks next time.
- **Ask Muse to update guide**: a pill by the data-as-of line. The
  guide is a snapshot; tapping the pill hands a refresh to Muse
  (durable agent request + instant agent task), which rewrites the
  whole dataset through the `updateGuide` action. See Server actions.

The design is a Charm app: OLED true-black page, large neutral-grey rows,
Muse blue (#007FFD) action pills, and a grey Close pill on detail views. Tapping any
row opens its detail view. A small widget view shows the top glance
picks.

> **All sample data in this template is fictional.** Card names,
> last-4 digits, merchants, spend figures, caps, point balances, and
> misses are round-number examples in the right shape, not anyone's
> real accounts or spending.

## Stack

- `client/` — React + TypeScript client (`src/App.tsx` is the full
  app, `src/Widget.tsx` the widget glance, `src/api.ts` the typed RPC
  client).
- `server/src/actions.ts` — server actions (see below).
- `server/src/schema.ts` — Drizzle schema for the guide's tables.
- `drizzle/` — SQL migrations that create those tables.
- `space.json` — the Muse Space manifest (slug, targets, runtime).

## Data model

One row of snapshot metadata plus six stored sets, all in
`server/src/schema.ts`:

| Table | Holds |
| --- | --- |
| `guide_meta` | Snapshot date label, period label, total missed value |
| `locations` | Merchant routings: merchant, trailing spend label, card to use, earn rate, hero flag |
| `categories` | Category routings: category, card to use, earn rate, optional period tag |
| `caps` | Quarterly caps: title, used / cap labels, percent used, amount left |
| `partners` | Transfer partners: name, standing tag, balance note, value per point |
| `misses` | Recent misses: label and missed amount |
| `wallet_cards` | Wallet cards: name, last-4, trailing spend, transaction count, role |
| `agent_requests` | Ask Muse outbox: one row per "Ask Muse to update guide" tap (`kind`, `handled` dedupe flag, `created_at`) |

Display strings (spend labels, rate labels, left-at-cap text) are
stored as text, so the seed is the single source of what the app
shows; there is no recomputation at read time.

## Server actions

All actions live in `server/src/actions.ts`. `seedGuide`, `getGuide`,
and `updateGuide` return the same full-guide response shape:

- **`seedGuide`** — the seed entry point (the client's equivalent of
  a `getState` bootstrap). It runs `seedIfEmpty`: if `guide_meta` is
  empty, it inserts the meta row and all sample locations, categories,
  caps, partners, misses, and wallet cards, then returns the full
  guide. If data already exists it inserts nothing, so it is safe to
  call on every first load; the client calls it automatically when
  the guide comes back unseeded.
- **`getGuide`** — reads everything back in stored sort order
  (meta, locations, categories, caps, partners, misses, wallet
  cards) and returns it in the response shape the client renders.
- **`updateGuide`** — replaces the entire dataset (meta, locations,
  categories, caps, partners, misses, and wallet cards) in one call
  and returns the stored guide. Called by Muse when refreshing the
  guide, e.g. after an Ask Muse handoff.
- **`createAgentRequest`** — the "Ask Muse to update guide" pill
  under the data-as-of line: inserts the request row first, then
  spawns an agent task that refreshes the guide from the parent Card
  Rewards space and the spend sources behind it, writes it through
  `updateGuide`, confirms the new as-of date in the main chat, and
  marks the request handled. If the spawn fails, the unhandled row
  remains for the polling backstop.
- **`listAgentRequests` / `markAgentRequestHandled`** — the polling
  backstop's read and close for unhandled handoffs; the handled flag
  is the single dedupe between the instant spawn and the backstop.

## Make it yours

1. Edit the sample rows in `seedIfEmpty` in
   `server/src/actions.ts`: replace the sample wallet cards with
   your cards (name and last-4 only — never a full card number),
   then set the category and merchant routings to whichever of your
   cards earns best for each.
2. Update the caps to your cards' real rotating-category caps and
   how far through them you are, and the partners to the transfer
   partners you actually use, with your own value-per-point
   estimates.
3. Keep the glance labels in `client/src/App.tsx` and
   `client/src/Widget.tsx` (`GLANCE_CARD_LABEL`) in sync with your
   category routings — they are the short card names shown in the
   top glance rows.
4. If the database was already seeded with the sample data, clear
   the guide tables (or delete the app's database) and let
   `seedGuide` re-seed with your rows.

## Notes from the original build

The original app was a full-stack TypeScript Space: data lives
server-side in the app's own storage, seeded once and read back on
open, with no external fetch at open time. The client never pulls in
server runtime code; its types come from the actions module through
a type-only import in `client/src/api.ts`.
