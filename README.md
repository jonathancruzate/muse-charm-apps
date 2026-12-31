# Muse Charm Apps — reusable templates

A collection of nine purpose-built apps for the **Muse Charm**, the small
round OLED companion device for Muse.
Each app is a fullstack TypeScript artifact (React client + server actions +
Drizzle schema) designed from the start for a ~2-inch round screen: glanceable
first screens, huge touch targets, true-black OLED backgrounds, and type sized
for a wrist-distance glance — not a phone UI shrunk down.

These are the public template versions of a working personal fleet. All
personal data has been removed and replaced with clearly fictional sample
seed data, so every template runs and renders meaningfully out of the box.
Fork one, swap in your own data source, and make it yours.

## The apps

| App | What it does |
| --- | --- |
| [muse-dash](muse-dash/) | **Muse Dash (Charm App)** — a glance dashboard of your agent's work: a big needs-you count, topical item groups, status counts, and today's agenda, fed by the same data as a full-size dashboard space. |
| [maps](maps/) | **Maps (Charm App)** — fully self-contained navigation: saved trips with in-app SVG route schematics drawn from stored route data, and step-by-step transit and turn-by-turn walking directions with per-leg distances and remaining time at your walking pace. No live map, no GPS, no external fetches. |
| [mail](mail/) | **Mail (Charm App)** — physical mail and package pickups: waiting pickups with large scannable QR codes (tap for a full-screen QR), in-transit packages, daily mail, and a durable *mark picked up* action. |
| [card-guide](card-guide/) | **Card Guide (Charm App)** — answers "which rewards card should I use?" by category and merchant, with quarterly cap progress, your wallet cards, partner upside, and recent misses. |
| [messages](messages/) | **Messages (Charm App)** — one unified cross-platform conversation list: exactly one row per contact or group chat, newest first, with needs-reply markers and staged drafts. |
| [email](email/) | **Email (Charm App)** — a unified Gmail + Outlook inbox: one newest-first list across both mailboxes, subject-based threading, and a read view per thread. |
| [passes](passes/) | **Passes (Charm App)** — a passes wallet for movie tickets and other QR passes: tap for a full-screen scannable code, mark used, delete, and add new passes through an "Ask Muse to add a pass" handoff (there is no on-device form or file picker). |
| [news](news/) | **News** — a glanceable stored edition of the day's top headlines: top story first, summaries from each article's own lede, an honest as-of label, an agent-run refresh, and a Continue with Muse in-Space chat pane (contract v3) for discussing any story. One Space serves every screen, Charm included. |
| [calculator](calculator/) | **Calculator** — a calculator for every screen from one Space: a one-page 480 by 480 keypad on the Charm, a scientific panel on wider layouts, durable server-side history (50 entries, tap to recall), a tip calculator with split, and a unit converter. |

## Design principles

Every app in this repo follows the same Charm design system:

- **Glance first.** The first screen answers one question in about seven
  seconds: a hero count, the top one or two items by name, and one primary
  action. Everything else is one tap away.
- **Native Charm scale.** Top inset of 48px to clear the round screen's top
  curve; primary buttons ~96px tall with ~31px labels; body text ~27px;
  nothing below 22px; list rows ~112px; gaps of at least 12px between
  targets. No hover-only actions.
- **OLED true black.** The page background is `#000000` in every scheme.
  Only rows, cards, and pills carry fills.
- **Three pill tiers.** Main rows are neutral grey (`#2c2c2c`) with near-white
  text; action pills are Muse blue (`#007FFD`) with white label and icon;
  dismiss/Close pills are a medium neutral grey with light text.
- **Self-contained.** Nothing external opens from a Charm app: no deep links
  out, no external embeds, no runtime fetches, no exceptions. Data is
  embedded or served by the app's own server actions; maps are drawn
  in-app as schematics from stored route data.
- **Fullstack, always.** Every app has a server layer with durable state and
  published actions, so state changes (marking a package picked up, adding a
  pass, syncing dashboard data) persist and stay reachable by the agent.
- **One Space, every screen (News, Calculator).** The two newest templates
  are regular Spaces that serve the Charm through a host-gated Charm
  breakpoint instead of a separate companion app: the same client lays out
  for Charm, phone, tablet, desktop, and DeX, and the Charm layout is
  selected by the host target, never by window size alone.

## Agent handoff: Continue with Muse

Every app in this repo uses the handoff pattern in some form (Messages and
Email's **Continue with Muse**, Maps / Mail / Card Guide / Passes' **Ask
Muse** pills): the button records a durable agent request through the app's own
server action (`createAgentRequest`), confirms in place ("Muse is on it"), and
fires an agent task carrying the conversation context, so your Muse picks the
thread up in chat and discusses the draft with you. A polling backstop
(`listAgentRequests` / `markAgentRequestHandled`) guarantees the request is
never lost or double-posted. See the per-app READMEs for the full contract.

News carries the pattern furthest: its Continue with Muse is an
in-Space chat pane (contract v3), opened from the app bar sparkle,
where per-story chips and messages carry an origin binding and
Muse answers in the pane and writes changes back to the story.
Calculator is the exception that proves the rule's scope: it has
no handoff at all, because its only server state is the history
its own actions serve.

In Messages and Email, the handoff carries a draft mode. The read view's
draft is editable in place, and three pills offer **Continue with Muse**
(review the staged draft together), **Edit draft with Muse** (revise it
together in chat; the approved final text is saved back to the app), and
**Send draft with Muse** (the agent shows the exact final text in chat and
sends it on the conversation's own channel only after you confirm it there).
Nothing is ever sent from the app itself.

## Using a template

1. Pick the app closest to what you want and copy its folder.
2. Read its `README.md` — each one documents the data model, the server
   actions, and exactly where the sample seed data lives.
3. Replace the fictional seed data with your own source: a static snapshot,
   a scheduled refresh action, or a live connector feed.
4. Keep the design tokens (scale, pill tiers, true-black ground) unless you
   are deliberately re-tuning for your own device testing.

## Sample data

Every name, address, message, card, trip, and QR payload in this repository
is fictional sample data, included so the templates render realistically.
The sample QR images encode only harmless sample strings such as
`SAMPLE-PICKUP-0000`. No real personal data, credentials, or account
information is included anywhere in this repo.

## Credits and further reading

The Charm geometry in these templates (safe zones, the camera
teardrop, the corner math, sensor behaviour) stands on the
measured device guide by **jdtimothy**:
[muse-charm-apps-demo](https://github.com/jdtimothy/muse-charm-apps-demo)
— full-screen Charm app design guide, safe-zone diagram, and
working examples, all measured on a real device. If you are
building for the Charm, read it; it is the best public reference
we know of, and our own design rules adopt it. Thank you,
jdtimothy.

## License

[MIT](LICENSE) — © 2026 jonathancruzate
([github.com/jonathancruzate](https://github.com/jonathancruzate)).
