# Messages (Charm App)

A unified cross-platform conversation list for the Muse Charm: one
list that brings conversations from many channels (SMS/RCS, Messenger,
WhatsApp, Snapchat, Reddit, Google Voice, and similar) together in a
single glanceable view.

> **All sample data in this template is fictional.** The conversations
> in `client/src/conversations.ts` use invented people, invented group
> chats, and invented message previews. No real conversation, contact,
> or message is included.

## What it does

- **One row per conversation.** Exactly one row per contact and one
  row per group chat, no matter how many channels that conversation
  spans. Rows are sorted newest first by latest activity.
- **Glance hero.** The main view opens with a large count of how many
  conversations need a reply, the two newest rows, and a "See all
  conversations" pill that scrolls to the full list.
- **Per-row signals.** Each row shows an initial avatar tinted per
  conversation, the latest-message preview, a channel badge (for
  example `SMS and RCS` or `Messenger`), the latest-activity time, and
  a dot marker on conversations that need a reply.
- **Read view.** Tapping a row opens the conversation in large type:
  the latest message, the staged draft reply in an editable field, and
  the draft handoff actions:
  - **Continue with Muse**: hands the conversation to the user's
    Muse agent to review the draft together (see the handoff contract
    below).
  - **Edit draft with Muse**: opens an editing session in chat; the
    edited text rides along with the handoff.
  - **Send draft with Muse**: the agent shows the exact final text in
    chat and sends it on the conversation's own channel only after the
    user confirms it there.
  - **Close**: returns to the list.
  A short line under the message notes that photos, videos, Snaps,
  and shares mentioned in a summary are viewable by asking Muse
  through that handoff; the Charm app itself displays text only.
- **As-of line and snapshot updates.** The main view carries a quiet
  as-of line computed from the data itself (the newest conversation's
  timestamp, e.g. "As of Dec 5, 9:36 PM"), so it always tells the
  truth about the snapshot. An **Ask Muse to update Messages**
  pill records a durable update request (`createUpdateRequest`,
  kind `update_messages`, same insert-first + spawn contract) whose
  agent task re-extracts the conversation source, republishes the
  app with the fresh snapshot, and reports the new as-of time in the
  main chat.
- **Widget.** `client/src/Widget.tsx` renders the needs-reply count
  and the newest conversation's name and channel, with no scrolling.

## Data model

Conversations are a **build-time snapshot embedded in the client**,
not database rows. They are presentation data, so they ship with the
app and need no runtime fetch, cron, or sync.

`client/src/conversations.ts` exports a `Conversation[]`:

| Field | Meaning |
| --- | --- |
| `name` | Contact or group chat name (the row's identity) |
| `rel` | Short relationship/context label shown in the read view |
| `kind` | Triage label, or `null`. `"Needs a reply"` drives the hero count and the row dot; other sample values include `"Acknowledgment"`, `"Callback"`, `"Worth a look"`, and `"Reddit question"` |
| `color` | Avatar background color (hex) |
| `channels` | Channel labels for this conversation, joined into the badge, e.g. `["SMS and RCS"]` or `["Messenger"]` |
| `lastLabel` | Latest-activity time as a display string, e.g. `"Dec 5, 9:36 PM ET"` |
| `what` | Latest-message preview / summary shown in the row and read view |
| `draftLabel` | Heading for the staged draft, e.g. `"Draft reply"` or `"Next step"` |
| `draft` | The staged draft text shown in the read view |
| `priority` | Optional flag for conversations to surface first in your own tooling |
| `isGroup` | `true` for group chats |

`client/src/convUtils.ts` derives the display state:

- `SORTED_CONVERSATIONS`: all conversations sorted newest first by
  parsing `lastLabel` (month/day/time; the sample labels are all from
  one Oct to Dec season, so a month/day/time key sorts correctly).
- `NEEDS_REPLY`: the subset with `kind === "Needs a reply"`.
- `AS_OF_LABEL`: the as-of line derived from the newest
  conversation's `lastLabel` (`SNAPSHOT_AS_OF_RAW`), so the label
  updates itself whenever the snapshot is regenerated.
- Helpers: `shortTime` (drops the trailing ` ET`), `channelLabel`
  (joins channels), and `initials` (avatar initials).

The only persisted server state is the agent-request queue.
`server/src/schema.ts` defines one Drizzle/SQLite table,
`agent_requests` (migrations in `drizzle/`):

| Column | Meaning |
| --- | --- |
| `id` | Auto-increment primary key |
| `kind` | Request type: `continue` (Continue with Muse) or `update_messages` (Ask Muse to update Messages); added by migration `0003` with default `continue` |
| `conversation_name` | Conversation the request is about |
| `channel` | Channel label snapshot at tap time |
| `latest_message` | Latest-message snapshot at tap time |
| `draft_text` | Draft snapshot at tap time (the in-app edited text when the user edited it first) |
| `draft_mode` | Draft mode the tap chose: `review`, `edit`, or `send`; added by migration `0004` with default `review` |
| `created_at` | When the request was recorded |
| `handled_at` | Set when the agent picks the request up; handled rows never list again |

## Server actions and the Continue with Muse handoff

`server/src/actions.ts` exposes four actions (typed end to end; the
client calls them through `client/src/api.ts`):

- `createAgentRequest({ conversationName, channel, latestMessage, draftText, draftMode?, draftEdited?, createdAt? }) -> { id }`
- `createUpdateRequest({ asOfLabel, createdAt? }) -> { id }`: the
  Ask Muse to update Messages handoff; records a
  `kind: "update_messages"` row in the same queue and spawns the
  re-extract-and-republish task described above.
- `listAgentRequests({}) -> { requests }`: unhandled requests of
  both kinds, newest first.
- `markAgentRequestHandled({ id }) -> { ok: true }`

### Handoff contract

The handoff is **insert-first, then spawn**:

1. The user taps one of the three draft handoff pills in a
   conversation's read view, choosing the `draftMode`: `review`
   (Continue with Muse), `edit` (Edit draft with Muse), or `send`
   (Send draft with Muse). If they edited the draft in the read view
   first, the edited text is what gets handed off (`draftEdited` set).
2. `createAgentRequest` inserts a durable `agent_requests` row with
   the full conversation snapshot and the mode, and returns its `id`.
3. Only after the insert succeeds, the action spawns an agent task via
   `ctx.agent.spawnTask`, carrying the request id plus the snapshot
   (conversation name, channel, latest message, draft, mode). The
   task instructs the agent to:
   - open the draft flow with the user in their main chat: name the
     conversation and channel, quote the latest message, and present
     the draft. In `review` mode it is discussed and refined; in
     `edit` mode the agent iterates on the text with the user; in
     `send` mode the agent shows the exact final text and **sends
     nothing to the contact until the user explicitly confirms that
     exact text in the chat**, then delivers it on the conversation's
     own channel and confirms what was sent; then
   - call `markAgentRequestHandled({ id })` exactly once.
   The spawn uses `expectsAction: "markAgentRequestHandled"` and
   `dedupeKey: "messages-continue-<id>"`.
4. If the spawn fails, the tap still succeeds and the unhandled row
   remains, so a watcher/backstop process can pick it up later via
   `listAgentRequests`. `handledAt` is the single dedupe mechanism:
   the instant path and the backstop can never double-post, because a
   request stops listing the moment it is marked handled.

To adapt the handoff, edit the task text built in
`createAgentRequest`: point it at your own chat/channel and your own
follow-up steps, but keep the insert-first order and the
mark-handled step, or the dedupe guarantee breaks.

## Layout

```
client/
  index.html
  build.mjs
  tsconfig.json
  src/
    App.tsx           main list view + read view
    Widget.tsx        needs-reply glance widget
    conversations.ts  the conversation snapshot (sample data here)
    convUtils.ts      sorting, needs-reply filter, display helpers
    api.ts            typed action client
    main.tsx, spaceTarget.ts, theme.css, globals.d.ts
server/
  tsconfig.json
  src/
    actions.ts        the three agent-request actions
    schema.ts         the agent_requests table
drizzle/              SQL migrations for agent_requests
space.json            Charm app manifest (name, slug, targets)
package.json, tsconfig.base.json, bunfig.toml, icon.webp
```

## Adapting this template

Feed it your own conversation snapshot:

1. Replace the array in `client/src/conversations.ts` with your own
   conversations, keeping the `Conversation` shape: one entry per
   contact or group chat, a `lastLabel` in the same
   `"Dec 5, 9:36 PM ET"` display format (or update the parser in
   `convUtils.ts` to match your format), and channel labels that
   match how your source names its channels.
2. Set `kind: "Needs a reply"` on the conversations you want counted
   in the hero and dotted in the list; use `null` for group chats or
   conversations with no triage label.
3. Stage a draft in `draft` / `draftLabel` for any conversation you
   want the read view to offer a Continue with Muse handoff for.
4. Regenerate the snapshot whenever your source data changes; the
   app itself deliberately does no runtime sync, so it stays
   self-contained. Freshness arrives through the agent instead: the
   Ask Muse to update Messages handoff re-extracts and republishes
   the snapshot, and the as-of line updates itself from the new data.
5. Update `space.json` (name/slug) and the spawn-task text in
   `server/src/actions.ts` to point the handoff at your own agent
   setup.

In the original app this snapshot was generated programmatically at
build time from a separate messages workspace: its thread and group
arrays were extracted, merged into one list, and sorted newest first,
with no conversation invented, edited, or dropped. That extraction
step is a good model: generate `conversations.ts`, do not hand-edit
it, in your own deployment.

## Notes

- There are no credentials, tokens, email addresses, or phone numbers
  in this template, and none are needed to run the UI with the sample
  data.
- Building and publishing a Charm app is done through the Muse
  space/artifact tooling for TypeScript spaces; `package.json`
  carries `typecheck` and `build` scripts for local checks.
