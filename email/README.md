# Email (Charm App) — Muse Charm template

A unified, cross-mailbox inbox built for the Muse Charm: Gmail and Outlook
threads in **one list**, threaded and merged across mailboxes, with a
glance view, a full list, a large-type read view, and a **Continue with
Muse** agent handoff.

This is a scrubbed open-source template. **All sample data is fictional**
(see `server/src/sample-data.ts`): invented senders such as "Sample
Airlines", "Harbor Bank", and "Maya Chen \<maya@example.com\>", invented
subjects, and a sample verification code of `000000` that unlocks nothing.
No real email, real address, or real account data is included.

## Views

- **Glance** — a hero numeral: drafts ready for review when any exist,
  otherwise the unread numeral (the mailboxes' own reported totals); the
  top two threads of the unified list, draft-ready threads first, and a
  "View all" pill.
- **List** — a "Ready for your review" section of draft-ready threads,
  then one row per thread, newest first: sender, subject, preview of the
  latest message, a message-count pill for multi-message threads, a
  Gmail/Outlook badge, and a per-mailbox unread totals line. A Refresh
  button re-runs the refresh pipeline.
- **Read** — the thread's messages, latest first, each with sender,
  subject, and excerpt, then the draft in an editable card (a **Save
  draft** pill appears when it changed). **Edit with Muse** and **Send
  with Muse** pills hand the thread and its draft to the agent
  (below).
- **Attachments are labeled, never opened.** A thread or message with an
  attachment shows a plain "Has attachment" label (paperclip glyph, no
  button) on the list row, in the read-view header, and on the message
  card, because the Charm cannot open attachments. The fact travels
  with the Continue with Muse handoff (below), so the agent fetches
  the attachment through the mailbox connector and surfaces it in the
  chat discussion instead.
- **Widget** (`client/src/Widget.tsx`) — the unread count and, at larger
  sizes, the newest thread's sender and subject.

## Data model

Drizzle / SQLite, migrations in `drizzle/`, schema in
`server/src/schema.ts`:

- `email_threads` — one row per per-mailbox conversation, deduped by
  `mailbox + externalThreadId` (`dedupe_key`). Holds the newest message's
  sender/subject/preview/body excerpt, `last_at`, unread and attachment
  flags, an optional staged draft (`draft_text` / `draft_label`), and a
  source `message_count`.
- `email_messages` — one row per individual message inside a thread, so
  the read view can show the whole conversation, not just the newest
  message.
- `meta` — key/value stamps: `last_refresh_at`, the source-reported
  unread totals (`gmail_unread_total`, `outlook_unread_total`,
  `outlook_unread_is_floor`), and the last refresh-issue stamp.
- `agent_requests` — the Continue with Muse outbox: one row per tap,
  carrying a snapshot of the thread (sender, address, subject, mailbox,
  excerpt, any draft, and a `has_attachment` flag — migration `0004`),
  an `intent` (`discuss`, `edit`, or `send` — migration `0005`), and a
  `handled` flag.

## Threading

Threading happens at read time in `getInbox` (`server/src/actions.ts`):

1. Messages sharing a mailbox + external thread id form a conversation.
2. Conversations in Gmail and Outlook with the **same normalized subject**
   (leading `Re:` / `Fwd:` / `Fw:` stripped, case-insensitive) **and at
   least one shared participant email** merge into a single cross-mailbox
   thread row (union-find over the per-mailbox groups).
3. The merged row's preview, sender, and timestamp come from its latest
   message; `messageCount` is the largest stored/source count; a row is
   unread if any of its messages is unread.

The sample data demonstrates both cases: "Quarterly report draft" spans
Gmail and Outlook and merges into one row, and "Lunch on Thursday?" holds
two messages in one Gmail thread.

## Server actions

All actions are defined in `server/src/actions.ts`:

- `getInbox` — returns the unified, merged thread list (newest first),
  the per-mailbox unread totals, and the last refresh stamp.
- `refreshEmail` — spawns a background agent task (the refresh pipeline,
  below) with dedupe key `email-charm-refresh`.
- `saveRefresh` — the ingest endpoint the refresh task calls exactly
  once. Accepts one payload item **per message**, dedupes threads by
  mailbox + thread id and messages by message id, rolls each thread row
  forward to its newest message, preserves staged drafts on existing
  threads, and stores the reported unread totals.
- `recordRefreshIssue` — records that a refresh could not complete,
  without stamping a fresh check time.
- `createAgentRequest` — the Continue with Muse handoff (below),
  carrying an `intent` (discuss / edit / send) and the current draft.
- `updateDraft` — saves an edited draft for a thread, so the read view,
  the next refresh, and any handoff all see the same draft.
- `markDraftSent` — clears a thread's draft and marks it read; called by
  the agent only after a send-intent reply actually went out.
- `listAgentRequests` / `markAgentRequestHandled` — the handoff outbox
  read and close actions, used by the watcher backstop.

## Refresh pipeline

`refreshEmail` spawns an agent task whose prompt (the `REFRESH_TASK`
constant in `server/src/actions.ts`) instructs the agent to:

1. Read unread + recent (14-day) inbox mail from **your Gmail connector**
   and **your Outlook connector** — in the original deployment these are
   connector CLIs; adapt the prompt to whatever mail connectors you have
   connected.
2. Parse each message into the `saveRefresh` shape (sender name/email,
   subject, preview, body excerpt for unread threads, UTC timestamp,
   thread/message ids, unread and attachment flags).
3. Include **all** mail, including verification-code and one-time-passcode
   emails, exactly as received.
4. For threads that genuinely expect a reply from the user, compose a
   short ready-to-send **prepared draft** (`draftText` / `draftLabel`) in
   the user's voice from the thread's facts — never for newsletters,
   receipts, tracking notices, verification codes, or automated alerts.
   Draft-ready threads are what the app surfaces for review.
5. Call `saveRefresh` once with every message plus the mailboxes'
   reported unread totals — or, if one mailbox rate-limits, save the
   other mailbox's mail; only if both fail, call `recordRefreshIssue`.

A daily managed cron (`email-charm-app-daily-refresh`, see `space.json`)
keeps the store current, and the client kicks off a refresh on first open
when the store is empty.

## Continue with Muse handoff

The read view carries two handoff pills, **Edit with Muse** and **Send
with Muse**, over the same `createAgentRequest` contract (a plain
discuss intent is also supported):

1. **Inserts first** — durably records the handoff (thread snapshot, the
   current draft including any unsaved edits, and the `intent`) in
   `agent_requests` and returns its id. An edited draft carried by the
   handoff is persisted first, so the app and the agent never diverge.
2. **Fires instantly** — spawns an agent task carrying the request id,
   intent, and the full snapshot, and then calls
   `markAgentRequestHandled` for that id:
   - **edit** — opens an edit session in the user's main chat; the
     approved final draft is saved back via `updateDraft`. Nothing is
     sent unless the user then explicitly asks for it in chat.
   - **send** — presents the exact final draft in the main chat and
     waits for the user's explicit go-ahead; only then does the agent
     reply through the matching mailbox connector (using the thread's
     latest message id), and on success calls `markDraftSent` to clear
     the draft. The app itself never sends.
   The request also carries the thread's attachment fact, resolved
   authoritatively at insert time (the client flag OR the stored thread
   row OR any stored message in the thread); when a thread has an
   attachment, the spawned task additionally instructs the agent to
   fetch it through the matching mailbox connector and surface it in the
   same chat discussion.
3. **Falls back safely** — if the spawn fails, the row stays unhandled
   and a watcher polling `listAgentRequests` picks it up. The `handled`
   flag is the single dedupe mechanism, so the instant path and the
   watcher can never double-post.

On success the pill confirms in place ("Muse is on it").

## Sample data

`server/src/sample-data.ts` exports `SAMPLE_REFRESH_PAYLOAD`: 10 sample
threads (12 messages) in the exact `saveRefresh` shape, with sample
unread totals (Gmail 6, Outlook 4). It includes a cross-mailbox thread,
a two-message single-mailbox thread, and a sample verification-code
email with the fake code `000000`, clearly labeled as sample. To try the
app without connecting mail, pass this payload to `saveRefresh` once.

## Adapting it

- **Connect your own mail sources** — point the `REFRESH_TASK` prompt at
  your Gmail and Outlook connectors (or any two mail sources that can
  produce the `saveRefresh` fields), and make sure the spawned agent can
  reach them.
- **Change the handoff target** — `createAgentRequest`'s spawned task
  opens the discussion in the user's main chat; adjust the task text to
  route it wherever your agent setup expects handoffs.
- **Time labels** — timestamps are stored in UTC and formatted in the
  viewer's local timezone at read time.
- **Platform pieces** — this is a Muse TypeScript space: the client is
  React + TanStack Query (`client/`), the server is typed actions over
  Drizzle/SQLite (`server/`), and `@hatch/space-sdk` (see `package.json`)
  is provided by the Muse spaces runtime.

## Layout

```
client/            React client (App, Widget, typed action client)
client/src/App.tsx       glance / list / read views
client/src/Widget.tsx    unread-count widget
server/src/actions.ts    getInbox, refresh, ingest, handoff actions
server/src/schema.ts     Drizzle schema
server/src/sample-data.ts  fictional demo payload (saveRefresh shape)
drizzle/           SQL migrations
space.json         space manifest (name, slug, targets, managed cron)
```
