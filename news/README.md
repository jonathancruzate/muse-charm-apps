# News

A glanceable top-headlines app: a stored edition of the day's top
stories with summaries and an as-of time, rendered on every screen
from one Space, including the Muse Charm.

> **Template note:** This is a scrubbed open-source template. It
> ships with no real headlines. The only sample data is the clearly
> fictional edition in
> [`server/src/sample-data.ts`](server/src/sample-data.ts):
> invented headlines from invented outlets ("The Sample Gazette",
> "Example News Wire", "The Daily Example") with article URLs on
> example.com. Publish it through the `publishStories` action to
> see the app populated.

## What it does

- **Stored edition, never a live fetch.** The client renders only
  the edition stored in the `stories` table. Muse publishes
  editions through `publishStories` (first seed, scheduled refresh,
  on-demand refresh); the page itself never fetches a feed.
- **Glance first.** The top story leads, the next four headlines
  follow as large rows, and a **See all headlines** pill expands
  the rest of the edition (10 to 14 stories). Each row shows the
  headline, source, section, and relative published time; the
  header carries an honest **As of** label taken from the stored
  edition's newest fetch time.
- **Story view.** Tapping a story opens its full 2 to 4 sentence
  summary, written from the article's own lede, with source and
  published time. Nothing external opens from the app; the stored
  article URL is data for the agent, not a link the reader taps.
- **Refresh.** The refresh control records a durable
  `refresh_news` agent request (`refreshNews`, insert first) and
  fires an agent task that gathers current top headlines from
  three sources (The Guardian, The New York Times, and a Google
  News RSS breadth pass), dedupes them, and republishes through
  `publishStories`. A scheduled daily refresh calls the same
  action.
- **Continue with Muse, in-Space chat (contract v3).** The app
  bar sparkle opens a chat pane inside the Space; there is no
  composer at rest. Per-story chips (**Discuss this story**,
  **Why it matters**) and composer messages call `sendMessage`
  with intent `embedded-chat`, the story context, and an origin
  binding (`continue-origin: news:<request-id>:<item-key>`).
  Muse answers in the pane through `postMuseReply` and writes
  changes back to the origin story through `applyContinueUpdate`
  (status, summary, note), never posting outside the Space.
  Publishing a new edition preserves those chat-owned fields
  where the headline matches, and never resurrects dismissed or
  done stories.
- **Widget view** (`client/src/Widget.tsx`) shows the top
  headlines at a glance.

One Space serves every screen: the Charm layout is host-gated
(`#hatch_target=charm`, plus the 480px breakpoint in
`client/src/theme.css`), and phone, tablet, desktop, and DeX
layouts come from the same client. There is no separate Charm
companion app.

## Layout

```
client/
  index.html        Entry page
  build.mjs         Client bundle build (via @hatch/space-sdk)
  tsconfig.json
  src/
    App.tsx         Edition views, story sheet, chat pane
    Widget.tsx      Top-headlines widget view
    api.ts          Typed RPC client (types flow from the server actions)
    main.tsx, spaceTarget.ts, theme.css, globals.d.ts
    widget-kit/     Shared widget frame, layouts, and primitives
server/
  tsconfig.json
  src/
    actions.ts      All server actions (see below)
    schema.ts       Drizzle schema (stories, agent_requests,
                    continue_updates, messages)
    sample-data.ts  Fictional sample edition (see above)
drizzle/            SQL migrations (0002 creates the news tables,
                    0003 drops the retired space_chat binding)
space.json          Space metadata (name, slug, runtime, targets)
package.json, tsconfig.base.json, bunfig.toml, icon.webp
```

## Data model

Four tables (`server/src/schema.ts`):

- **`stories`**: one row per story in the current edition.
  `headline`, `source`, optional `section`, `summary`, optional
  article `url`, `publishedAt`, `fetchedAt`, plus the chat-owned
  `status`, `note`, and `updatedFromChatAt` that publishing
  preserves by headline match. A story's stable item key is
  `story-<headline-slug>`, derived in the actions, so it survives
  edition replacement even though row ids do not.
- **`agent_requests`**: the durable handoff outbox. One row per
  refresh or chat request, inserted before the instant agent
  spawn fires; `handled` is the single dedupe flag between the
  instant spawn and the polling backstop. Rows carry `kind`,
  `intent`, a JSON `payload` (message text plus story context),
  and the origin binding (`originSlug`, `originItemKey`,
  `originTag`).
- **`messages`**: the in-Space chat pane conversation (`role`
  `user` or `muse`, `text`, the `requestId` it answers, and a
  unique `replyId` that makes `postMuseReply` idempotent).
- **`continue_updates`**: the append-only write-back log. Each
  row carries a unique `updateId`, the request and item key, a
  JSON `patch`, and a `changeNote`.

## Server actions

All actions are defined in `server/src/actions.ts` with
`defineAction` from `@hatch/space-sdk`, validated with Zod, and
typed end to end: the client's `api.ts` imports the action types
only, so request/response shapes never drift.

- **`listStories({})` → `{ stories, asOf }`**: the stored
  edition, newest published first, dismissed and done stories
  filtered out. `asOf` is the newest `fetchedAt` in the edition.
- **`publishStories({ stories })` → `{ count }`**: replaces the
  stored edition atomically. Each story needs a headline,
  source, summary, and publication time; section and URL are
  optional. Chat-owned fields are preserved where the headline
  matches, reconciled against the write-back log. Called by
  Muse only.
- **`refreshNews({})` → `{ id, spawned, originTag }`**: records
  the durable refresh request and fires the gathering agent
  task described above. This is the scheduled daily refresh
  entry point.
- **`sendMessage({ text, intent?, originItemKey?, originContext? })`
  → `{ messageId, requestId, spawned, originTag, originItemKey }`**:
  inserts the pane message and its agent request first, then
  spawns Muse to answer in the pane.
- **`postMuseReply({ replyId, requestId?, text })` →
  `{ ok, deduped, messageId }`**: posts Muse's pane reply;
  idempotent on `replyId`, and marks the request handled.
- **`listMessages({})` → `{ messages }`**: the pane conversation,
  oldest first.
- **`createAgentRequest({ kind, ...story snapshot })` →
  `{ id, spawned, originTag, originItemKey }`**: the general
  handoff entry (`news_story`, `refresh_news`, `embedded_chat`);
  insert first, spawn second, unhandled row remains for the
  backstop if the spawn fails.
- **`listAgentRequests({ includeHandled })` →
  `{ requests, continueContractVersion }`**: unhandled requests
  by default, oldest first, each with its origin binding and
  last write-back time.
- **`markAgentRequestHandled({ requestId })` → `{ ok: true }`**:
  marks one request handled so it no longer lists as unhandled.
- **`applyContinueUpdate({ updateId, patch, ... })` →
  `{ ok, applied, ignored }`**: the contract v3 write-back.
  Idempotent on `updateId`; applies `status`, `summary`
  (`details` aliases it), and `note` to the origin story,
  stamps `updatedFromChatAt`, logs everything, never deletes.
- **`listContinueUpdates({ requestId?, itemKey? })` →
  `{ updates, continueContractVersion }`**: the write-back log,
  newest last, patches parsed back to JSON objects.

Every mutating action calls `ctx.invalidateQueries()` so open
clients refresh.

## Sample data

The app ships with an empty edition. To see it populated, invoke
`publishStories` once with `SAMPLE_STORIES` from
`server/src/sample-data.ts`: six invented stories from three
invented outlets, newest first. Replace them by publishing a
real edition gathered from your own news sources, or by wiring
the refresh spawn to your connectors.

## How to adapt it

- **Rename the space:** update `name`/`slug` in `space.json`,
  the `<title>` in `client/index.html`, `name` in
  `package.json`, and `ORIGIN_SLUG` in
  `server/src/actions.ts` (the origin tag prefix follows the
  slug).
- **Different sources:** the refresh spawn text in
  `spawnRefreshTask` names the three sources and their rules
  (dedupe by headline, skip live blogs, summaries only from the
  article's own text, never a redirect URL). Point it at your
  own source tools and keep the rules.
- **Edition size:** the publish schema accepts 1 to 30 stories;
  the glance layout assumes 10 to 14.
- **Continue contract:** the chat pane, origin binding, and
  write-back follow the Continue with Muse contract v3
  (`continueContractVersion` in the actions). Other apps in
  this repo implement the same contract; keep the shapes in
  sync if you change one.

## Notes

- Runtime: TypeScript space (`space.json`, `platformVersion`
  33), React 19 client, Bun build, Drizzle ORM over SQLite. The
  `@hatch/space-sdk` dependency in `package.json` points at a
  local SDK tarball path; point it at your own build of the SDK
  when building outside the Muse environment.
- This template is a source-level port of the working app, not
  a build-tested artifact: it was not compiled or run as part
  of the sync. Paths in comments that referenced the original
  environment were generalized.
- No credentials, tokens, or environment values are used or
  included. The refresh and chat spawns assume an agent host
  that can run the source tools named in the spawn text.
