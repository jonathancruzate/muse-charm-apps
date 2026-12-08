// Actions for Email (Charm App): a glanceable unified inbox for the
// Muse Charm, fed by the same Gmail + Outlook refresh pipeline as the
// Email space, plus the Continue with Muse handoff outbox.
//
// Threads are real mailbox data: refreshEmail spawns a background agent
// task that reads both mailboxes through their connector CLIs and
// lands rows through saveRefresh (dedupe by mailbox + thread id).
// createAgentRequest durably records a "discuss this email with me"
// handoff (thread snapshot + any existing draft), then fires it
// instantly: it spawns an agent task at tap time to open the draft
// discussion right away and close the request with
// markAgentRequestHandled. If the spawn fails, the unhandled row
// remains for the watcher backstop (listAgentRequests), and the
// handled flag is the single dedupe mechanism between the two paths.

import {
defineAction,
z,
type ActionsModule,
type Ctx,
} from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import * as schema from "./schema";

const messageOut = z.object({
  id: z.number(),
  mailbox: z.enum(["gmail", "outlook"]),
  senderName: z.string(),
  senderEmail: z.string(),
  subject: z.string(),
  excerpt: z.string(),
  timeLabel: z.string(),
  unread: z.boolean(),
  hasAttachment: z.boolean(),
});

const threadOut = z.object({
  id: z.number(),
  mailbox: z.enum(["gmail", "outlook"]),
  externalThreadId: z.string(),
  senderName: z.string(),
  senderEmail: z.string(),
  subject: z.string(),
  preview: z.string(),
  bodyExcerpt: z.string().nullable(),
  lastAt: z.string(),
  timeLabel: z.string(),
  unread: z.boolean(),
  hasAttachment: z.boolean(),
  draftText: z.string().nullable(),
  draftLabel: z.string().nullable(),
  messageCount: z.number(),
  messages: z.array(messageOut),
});

const inboxResponse = z.object({
  threads: z.array(threadOut),
  totals: z.object({
    totalUnread: z.number(),
    totalUnreadLabel: z.string(),
    gmailUnread: z.number(),
    gmailUnreadLabel: z.string(),
    outlookUnread: z.number(),
    outlookUnreadLabel: z.string(),
    outlookIsFloor: z.boolean(),
    storedUnread: z.number(),
  }),
  lastRefreshAt: z.string().nullable(),
});

type InboxResponse = z.infer<typeof inboxResponse>;
type ThreadOut = z.infer<typeof threadOut>;

function timeLabelFor(d: Date): string {
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
  if (sameDay) return time;
  const date = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(d);
  return `${date}, ${time}`;
}

function parseCount(meta: Map<string, string>, key: string): number | null {
  const raw = meta.get(key);
  if (raw == null) return null;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function normalizeSubject(subject: string): string {
  let s = subject.trim();
  for (;;) {
    const next = s.replace(/^(re|fwd|fw)\s*:\s*/i, "");
    if (next === s) break;
    s = next.trim();
  }
  return s.toLowerCase();
}

type StoredMessage = {
  id: number;
  mailbox: "gmail" | "outlook";
  senderName: string;
  senderEmail: string;
  subject: string;
  excerpt: string;
  at: Date;
  unread: boolean;
  hasAttachment: boolean;
};

async function loadInbox(ctx: Ctx): Promise<InboxResponse> {
  const db = ctx.db<typeof schema>();
  const [rows, msgRows, metaRows] = await Promise.all([
    db
      .select()
      .from(schema.emailThreads)
      .orderBy(desc(schema.emailThreads.lastAt))
      .limit(120),
    db
      .select()
      .from(schema.emailMessages)
      .orderBy(desc(schema.emailMessages.at)),
    db.select().from(schema.meta),
  ]);
  const meta = new Map(metaRows.map((m) => [m.key, m.value]));

  // Messages per stored (per-mailbox) thread row; a thread row with no
  // stored messages yet shows its own newest message as its one message.
  const msgsByThread = new Map<number, StoredMessage[]>();
  for (const m of msgRows) {
    const list = msgsByThread.get(m.threadId) ?? [];
    list.push({
      id: m.id,
      mailbox: m.mailbox,
      senderName: m.senderName,
      senderEmail: m.senderEmail,
      subject: m.subject,
      excerpt: m.bodyExcerpt ?? m.preview,
      at: m.at,
      unread: m.unread,
      hasAttachment: m.hasAttachment,
    });
    msgsByThread.set(m.threadId, list);
  }
  // Collapse duplicate copies of the same message within a thread
  // (e.g. a backfilled row plus the same message re-ingested by a
  // later refresh under a different dedupe key): same mailbox, sender,
  // instant, and subject means one message; keep the fuller excerpt.
  for (const [threadId, list] of msgsByThread) {
    const byKey = new Map<string, StoredMessage>();
    for (const m of list) {
      const key = `${m.mailbox}|${m.senderEmail.toLowerCase()}|${m.at.getTime()}|${normalizeSubject(m.subject)}`;
      const prev = byKey.get(key);
      if (!prev || m.excerpt.length > prev.excerpt.length) {
        byKey.set(
          key,
          prev
            ? {
                ...m,
                unread: m.unread || prev.unread,
                hasAttachment: m.hasAttachment || prev.hasAttachment,
              }
            : m,
        );
      } else if (
        (m.unread && !prev.unread) ||
        (m.hasAttachment && !prev.hasAttachment)
      ) {
        byKey.set(key, {
          ...prev,
          unread: prev.unread || m.unread,
          hasAttachment: prev.hasAttachment || m.hasAttachment,
        });
      }
    }
    msgsByThread.set(threadId, [...byKey.values()]);
  }

  type Group = {
    rows: typeof rows;
    messages: StoredMessage[];
    participants: Set<string>;
    normSubject: string;
  };
  const groups: Group[] = rows.map((r) => {
    const messages = msgsByThread.get(r.id) ?? [
      {
        id: -r.id,
        mailbox: r.mailbox,
        senderName: r.senderName,
        senderEmail: r.senderEmail,
        subject: r.subject,
        excerpt: r.bodyExcerpt ?? r.preview,
        at: r.lastAt,
        unread: r.unread,
        hasAttachment: r.hasAttachment,
      },
    ];
    const participants = new Set<string>([r.senderEmail.toLowerCase()]);
    for (const m of messages) participants.add(m.senderEmail.toLowerCase());
    return {
      rows: [r],
      messages,
      participants,
      normSubject: normalizeSubject(r.subject),
    };
  });

  // Merge the same conversation across mailboxes: same normalized
  // subject and at least one shared participant email. Union-find over
  // the per-mailbox groups.
  const parent = groups.map((_, i) => i);
  const find = (i: number): number => {
    let root = i;
    while (parent[root] !== root) root = parent[root] ?? root;
    return root;
  };
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i];
      const b = groups[j];
      if (!a || !b) continue;
      if (a.rows[0]?.mailbox === b.rows[0]?.mailbox) continue;
      if (!a.normSubject || a.normSubject !== b.normSubject) continue;
      const shared = [...a.participants].some((p) => b.participants.has(p));
      if (!shared) continue;
      const ra = find(i);
      const rb = find(j);
      if (ra !== rb) parent[rb] = ra;
    }
  }
  const merged = new Map<number, Group>();
  groups.forEach((g, i) => {
    const root = find(i);
    const existing = merged.get(root);
    if (!existing) {
      merged.set(root, {
        rows: [...g.rows],
        messages: [...g.messages],
        participants: new Set(g.participants),
        normSubject: g.normSubject,
      });
    } else {
      existing.rows.push(...g.rows);
      existing.messages.push(...g.messages);
      for (const p of g.participants) existing.participants.add(p);
    }
  });

  const threads: ThreadOut[] = [...merged.values()]
    .map((g): ThreadOut | null => {
      const messages = [...g.messages].sort(
        (a, b) => b.at.getTime() - a.at.getTime(),
      );
      const latest = messages[0];
      const rep =
        g.rows.reduce((a, b) => (b.lastAt > a.lastAt ? b : a)) ?? g.rows[0];
      if (!latest || !rep) return null;
      const draftRow =
        g.rows.find((r) => r.draftText) ?? rep;
      return {
        id: rep.id,
        mailbox: rep.mailbox,
        externalThreadId: rep.externalThreadId,
        senderName: latest.senderName,
        senderEmail: latest.senderEmail,
        subject: latest.subject || rep.subject,
        preview: latest.excerpt,
        bodyExcerpt: latest.excerpt,
        lastAt: latest.at.toISOString(),
        timeLabel: timeLabelFor(latest.at),
        unread: messages.some((m) => m.unread),
        hasAttachment:
          g.rows.some((r) => r.hasAttachment) ||
          messages.some((m) => m.hasAttachment),
        draftText: draftRow.draftText,
        draftLabel: draftRow.draftLabel,
        messageCount: Math.max(
          messages.length,
          ...g.rows.map((r) => r.messageCount),
        ),
        messages: messages.map((m) => ({
          id: m.id,
          mailbox: m.mailbox,
          senderName: m.senderName,
          senderEmail: m.senderEmail,
          subject: m.subject,
          excerpt: m.excerpt,
          timeLabel: timeLabelFor(m.at),
          unread: m.unread,
          hasAttachment: m.hasAttachment,
        })),
      };
    })
    .filter((t): t is ThreadOut => t !== null)
    .sort((a, b) => (a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : 0))
    .slice(0, 60);

  const storedGmailUnread = msgRows.filter(
    (m) => m.mailbox === "gmail" && m.unread,
  ).length;
  const storedOutlookUnread = msgRows.filter(
    (m) => m.mailbox === "outlook" && m.unread,
  ).length;

  // Unread totals come from the mailboxes' own counts as reported by
  // the last refresh; the stored-thread counts are the fallback before
  // the first refresh lands.
  const gmailUnread = parseCount(meta, "gmail_unread_total") ?? storedGmailUnread;
  const outlookUnread =
    parseCount(meta, "outlook_unread_total") ?? storedOutlookUnread;
  const outlookIsFloor = meta.get("outlook_unread_is_floor") === "1";
  const totalUnread = gmailUnread + outlookUnread;
  const anyFloor = outlookIsFloor;

  return {
    threads,
    totals: {
      totalUnread,
      totalUnreadLabel: `${totalUnread}${anyFloor ? "+" : ""}`,
      gmailUnread,
      gmailUnreadLabel: `${gmailUnread}`,
      outlookUnread,
      outlookUnreadLabel: `${outlookUnread}${outlookIsFloor ? "+" : ""}`,
      outlookIsFloor,
      storedUnread: storedGmailUnread + storedOutlookUnread,
    },
    lastRefreshAt: meta.get("last_refresh_at") ?? null,
  };
}

const threadIn = z.object({
  mailbox: z.enum(["gmail", "outlook"]),
  externalThreadId: z.string().min(1).max(500),
  externalMessageId: z.string().max(500).optional(),
  senderName: z.string().min(1).max(300),
  senderEmail: z.string().min(1).max(300),
  subject: z.string().max(500),
  preview: z.string().max(2000),
  bodyExcerpt: z.string().max(8000).optional(),
  lastAt: z.string().min(1),
  unread: z.boolean(),
  hasAttachment: z.boolean().optional(),
  draftText: z.string().max(4000).optional(),
  draftLabel: z.string().max(100).optional(),
  messageCount: z.number().int().min(1).max(200).optional(),
});

const savePayload = z.object({
  threads: z.array(threadIn).max(240),
  gmailUnreadTotal: z.number().int().min(0).max(100000).optional(),
  outlookUnreadTotal: z.number().int().min(0).max(100000).optional(),
  outlookUnreadIsFloor: z.boolean().optional(),
});

const REFRESH_TASK = [
  "Refresh Email (Charm App) from your two mailboxes. Finish by calling saveRefresh exactly once with all threads you found plus the unread totals, or recordRefreshIssue exactly once if both mailboxes fail or rate-limit.",
  "",
  "Gmail lane: use your Gmail connector CLI (see your Gmail connector's documentation). List unread messages (its reported result count is the Gmail unread total), then list recent inbox messages from the last 14 days. For unread threads, read message bodies to get a body excerpt. Parse the sender into senderName and senderEmail (split 'Name <email>'), subject, snippet/preview, and the message timestamp (UTC) as lastAt; use the Gmail thread id as externalThreadId when present, otherwise the message id. unread=true for messages in the unread set. Record the attachment flag for EVERY message: set hasAttachment=true when the message carries an attachment (attachment indicator, file list, or attachment parts in the payload), and hasAttachment=false when it has none; never omit it for Gmail.",
  "Outlook lane: use your Outlook connector CLI (see your Outlook connector's documentation). List the inbox, and list unread messages. Parse the sender into senderName/senderEmail, subject, preview, and the received timestamp (UTC) as lastAt; use the conversation id as externalThreadId, the message id as externalMessageId, invert is_read to unread, and carry has_attachments. If the unread list is paged and returns a full page, report outlookUnreadTotal as the number you could verify and set outlookUnreadIsFloor=true; if it returns fewer than a full page, that count is exact and outlookUnreadIsFloor=false.",
  "Include ALL emails, including verification-code and one-time-passcode emails (subjects or previews about verification codes, security codes, sign-in codes, or one-time passwords): include them in the payload like any other email.",
  "Send ONE payload item per MESSAGE, not per thread: messages in the same thread share externalThreadId but each carries its own externalMessageId, sender, lastAt, preview, and unread flag, so a thread's earlier messages are stored too. Dedupe only exact duplicate messages (same mailbox + externalMessageId). messageCount on each item is the total number of messages you saw in that thread (default 1). bodyExcerpt: first ~2000 chars of that message's body when you read it, otherwise omit. Do NOT invent subjects, previews, senders, or totals. Codes that appear in real emails are that email's content: include them in the preview/bodyExcerpt exactly as they appear, never replace them with placeholders and never drop the email because it contains a code. If one mailbox rate-limits (429 / connector_rate_limited), still save the other mailbox's threads via saveRefresh. Only when BOTH fail, call recordRefreshIssue with note 'Mail refresh blocked'.",
  "saveRefresh argument shape: { threads: [{ mailbox: 'gmail'|'outlook', externalThreadId, externalMessageId?, senderName, senderEmail, subject, preview, bodyExcerpt?, lastAt (ISO), unread, hasAttachment?, draftText?, draftLabel?, messageCount? }], gmailUnreadTotal?, outlookUnreadTotal?, outlookUnreadIsFloor? }",
].join("\n");

const agentRequestOut = z.object({
  id: z.number(),
  threadId: z.number(),
  externalThreadId: z.string(),
  sender: z.string(),
  emailAddress: z.string(),
  subject: z.string(),
  mailbox: z.string(),
  excerpt: z.string(),
  draftText: z.string().nullable(),
  hasAttachment: z.boolean(),
  createdAt: z.string(),
});

const listRequestsResponse = z.object({
  requests: z.array(agentRequestOut),
});

const okResponse = z.object({ ok: z.literal(true) });

export const Actions = {
  getInbox: defineAction({
    description:
      "Returns the unified cross-mailbox thread list (Gmail and Outlook merged, newest first), the source-reported unread totals per mailbox, and the last refresh stamp.",
    request: z.object({}),
    response: inboxResponse,
    async handler(ctx): Promise<InboxResponse> {
      return loadInbox(ctx);
    },
  }),

  refreshEmail: defineAction({
    description:
      "Starts a background refresh that re-reads the Gmail and Outlook inboxes and stores threads and unread totals via saveRefresh.",
    request: z.object({}),
    response: z.object({ started: z.boolean(), message: z.string() }),
    async handler(ctx) {
      const result = await ctx.agent.spawnTask(REFRESH_TASK, {
        expectsAction: "saveRefresh",
        dedupeKey: "email-charm-refresh",
      });
      if (!result.ok)
        return { started: false, message: "The check could not be started." };
      return { started: true, message: "Checking mail." };
    },
  }),

  saveRefresh: defineAction({
    description:
      "Ingests email threads and unread totals gathered from Gmail and Outlook. Dedupes by mailbox and thread id; preserves edited drafts on existing threads.",
    request: savePayload,
    response: z.object({
      ok: z.literal(true),
      added: z.number(),
      updated: z.number(),
    }),
    async handler(
      ctx,
      args,
    ): Promise<{ ok: true; added: number; updated: number }> {
      const db = ctx.db<typeof schema>();
      let added = 0;
      let updated = 0;
      for (const t of args.threads) {
        const dedupeKey = `${t.mailbox}:${t.externalThreadId}`;
        const lastAt = new Date(t.lastAt);
        if (Number.isNaN(lastAt.getTime())) continue;
        const existing = await db
          .select()
          .from(schema.emailThreads)
          .where(eq(schema.emailThreads.dedupeKey, dedupeKey))
          .limit(1);
        const row = existing[0];
        let threadRowId: number;
        if (row) {
          threadRowId = row.id;
          if (lastAt.getTime() >= row.lastAt.getTime()) {
            await db
              .update(schema.emailThreads)
              .set({
                externalMessageId:
                  t.externalMessageId ?? row.externalMessageId,
                senderName: t.senderName,
                senderEmail: t.senderEmail,
                subject: t.subject || row.subject,
                preview: t.preview || row.preview,
                bodyExcerpt: t.bodyExcerpt ?? row.bodyExcerpt,
                lastAt,
                unread: t.unread,
                hasAttachment: t.hasAttachment ?? row.hasAttachment,
                messageCount: Math.max(
                  t.messageCount ?? 1,
                  row.messageCount,
                ),
                updatedAt: new Date(),
              })
              .where(eq(schema.emailThreads.id, row.id));
            updated++;
          }
        } else {
          const inserted = await db
            .insert(schema.emailThreads)
            .values({
              mailbox: t.mailbox,
              dedupeKey,
              externalThreadId: t.externalThreadId,
              externalMessageId: t.externalMessageId ?? null,
              senderName: t.senderName,
              senderEmail: t.senderEmail,
              subject: t.subject,
              preview: t.preview,
              bodyExcerpt: t.bodyExcerpt ?? null,
              lastAt,
              unread: t.unread,
              hasAttachment: t.hasAttachment ?? false,
              draftText: t.draftText ?? null,
              draftLabel: t.draftLabel ?? null,
              messageCount: t.messageCount ?? 1,
            })
            .returning({ id: schema.emailThreads.id });
          const insertedRow = inserted[0];
          if (!insertedRow) continue;
          threadRowId = insertedRow.id;
          added++;
        }
        // Store the message itself so the read view can show the whole
        // thread, not just its newest message.
        const msgKey = t.externalMessageId
          ? `${t.mailbox}:msg:${t.externalMessageId}`
          : `${t.mailbox}:${t.externalThreadId}:${lastAt.toISOString()}:${t.senderEmail}`;
        let existingMsg = await db
          .select()
          .from(schema.emailMessages)
          .where(eq(schema.emailMessages.dedupeKey, msgKey))
          .limit(1);
        if (!existingMsg[0]) {
          // Same message already stored under another key (e.g. the
          // backfilled legacy row): match on thread + instant + sender
          // and update that row instead of inserting a duplicate.
          const sameThread = await db
            .select()
            .from(schema.emailMessages)
            .where(eq(schema.emailMessages.threadId, threadRowId));
          const dupe = sameThread.find(
            (m) =>
              m.at.getTime() === lastAt.getTime() &&
              m.senderEmail.toLowerCase() === t.senderEmail.toLowerCase(),
          );
          if (dupe) existingMsg = [dupe];
        }
        const msgRow = existingMsg[0];
        if (msgRow) {
          await db
            .update(schema.emailMessages)
            .set({
              dedupeKey: msgRow.dedupeKey.startsWith("legacy:")
                ? msgKey
                : msgRow.dedupeKey,
              preview: t.preview || msgRow.preview,
              bodyExcerpt: t.bodyExcerpt ?? msgRow.bodyExcerpt,
              unread: t.unread,
              hasAttachment: t.hasAttachment ?? msgRow.hasAttachment,
            })
            .where(eq(schema.emailMessages.id, msgRow.id));
        } else {
          await db.insert(schema.emailMessages).values({
            threadId: threadRowId,
            dedupeKey: msgKey,
            externalMessageId: t.externalMessageId ?? null,
            mailbox: t.mailbox,
            senderName: t.senderName,
            senderEmail: t.senderEmail,
            subject: t.subject,
            preview: t.preview,
            bodyExcerpt: t.bodyExcerpt ?? null,
            at: lastAt,
            unread: t.unread,
            hasAttachment: t.hasAttachment ?? false,
          });
        }
      }
      const nowIso = new Date().toISOString();
      const stmts: BatchItem<"sqlite">[] = [
        db
          .insert(schema.meta)
          .values({ key: "last_refresh_at", value: nowIso })
          .onConflictDoUpdate({
            target: schema.meta.key,
            set: { value: nowIso },
          }),
        db
          .delete(schema.meta)
          .where(eq(schema.meta.key, "last_refresh_issue_at")),
      ];
      if (args.gmailUnreadTotal != null) {
        stmts.push(
          db
            .insert(schema.meta)
            .values({
              key: "gmail_unread_total",
              value: String(args.gmailUnreadTotal),
            })
            .onConflictDoUpdate({
              target: schema.meta.key,
              set: { value: String(args.gmailUnreadTotal) },
            }),
        );
      }
      if (args.outlookUnreadTotal != null) {
        stmts.push(
          db
            .insert(schema.meta)
            .values({
              key: "outlook_unread_total",
              value: String(args.outlookUnreadTotal),
            })
            .onConflictDoUpdate({
              target: schema.meta.key,
              set: { value: String(args.outlookUnreadTotal) },
            }),
        );
      }
      if (args.outlookUnreadIsFloor != null) {
        stmts.push(
          db
            .insert(schema.meta)
            .values({
              key: "outlook_unread_is_floor",
              value: args.outlookUnreadIsFloor ? "1" : "0",
            })
            .onConflictDoUpdate({
              target: schema.meta.key,
              set: { value: args.outlookUnreadIsFloor ? "1" : "0" },
            }),
        );
      }
      const [first, ...rest] = stmts;
      if (first) await db.batch([first, ...rest]);
      ctx.invalidateQueries();
      return { ok: true as const, added, updated };
    },
  }),

  recordRefreshIssue: defineAction({
    description:
      "Records that an email refresh could not complete, without stamping a fresh check time.",
    request: z.object({ note: z.string().trim().min(1).max(500) }),
    response: okResponse,
    async handler(ctx, args): Promise<{ ok: true }> {
      void args.note;
      const db = ctx.db<typeof schema>();
      const nowIso = new Date().toISOString();
      await db
        .insert(schema.meta)
        .values({ key: "last_refresh_issue_at", value: nowIso })
        .onConflictDoUpdate({
          target: schema.meta.key,
          set: { value: nowIso },
        });
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  createAgentRequest: defineAction({
    description:
      "Records a Continue with Muse handoff for one email thread and fires it instantly: after the durable insert, it spawns an agent task carrying the request id and the full thread snapshot (including whether the thread has an attachment, so the agent fetches and surfaces it in the main chat) to open the draft discussion with the user right away and then mark the request handled. If the spawn fails, the unhandled row remains for the watcher backstop.",
    request: z.object({
      threadId: z.number().int().positive(),
      sender: z.string().min(1).max(300),
      emailAddress: z.string().min(1).max(300),
      subject: z.string().max(500),
      mailbox: z.string().min(1).max(40),
      preview: z.string().max(8000),
      draftText: z.string().max(4000).optional(),
      hasAttachment: z.boolean().optional(),
      createdAt: z.string().max(40).optional(),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select({
          id: schema.emailThreads.id,
          externalThreadId: schema.emailThreads.externalThreadId,
          bodyExcerpt: schema.emailThreads.bodyExcerpt,
          hasAttachment: schema.emailThreads.hasAttachment,
        })
        .from(schema.emailThreads)
        .where(eq(schema.emailThreads.id, args.threadId))
        .limit(1);
      const thread = rows[0];
      // Authoritative attachment fact: the client flag OR the stored
      // thread row OR any stored message in the thread. The Charm
      // cannot open attachments, so this flag is what lets Muse
      // fetch and surface the attachment in the main chat instead.
      let hasAttachment = args.hasAttachment ?? false;
      if (thread?.hasAttachment) hasAttachment = true;
      if (!hasAttachment && thread) {
        const msgRows = await db
          .select({ hasAttachment: schema.emailMessages.hasAttachment })
          .from(schema.emailMessages)
          .where(eq(schema.emailMessages.threadId, thread.id));
        if (msgRows.some((m) => m.hasAttachment)) hasAttachment = true;
      }
      const createdAt = args.createdAt ? new Date(args.createdAt) : new Date();
      const excerpt = thread?.bodyExcerpt ?? args.preview;
      const result = await db
        .insert(schema.agentRequests)
        .values({
          threadId: args.threadId,
          externalThreadId: thread?.externalThreadId ?? String(args.threadId),
          sender: args.sender,
          emailAddress: args.emailAddress,
          subject: args.subject,
          mailbox: args.mailbox,
          excerpt,
          draftText: args.draftText ?? null,
          hasAttachment,
          createdAt: Number.isNaN(createdAt.getTime()) ? new Date() : createdAt,
        })
        .returning({ id: schema.agentRequests.id });
      const inserted = result[0];
      if (!inserted) {
        throw new Error("createAgentRequest: insert returned no rows");
      }
      ctx.invalidateQueries();
      // Instant firing: spawn the discussion task at tap time. The
      // durable row above is inserted first, so if this spawn fails
      // the unhandled row remains and the existing watcher
      // backstop picks it up. The handled flag is the single dedupe
      // mechanism: whichever path (instant task or watcher) posts
      // first marks the row handled, and the other path then sees
      // no unhandled row, so the discussion can never double-post.
      const handoffTask = [
        `Continue with Muse handoff from Email (Charm App), request id ${inserted.id}. This was fired instantly at tap time; act on it now.`,
        "",
        "What to do, in order:",
        "1. Open the draft discussion with the user in their main chat immediately: post a message to the user in that main chat that presents this email thread (sender, subject, and the excerpt below), and starts the draft discussion: if an existing draft is included below, present that draft for their review and ask how they want to adjust or send it; if no draft is included, propose a concise starting reply direction and ask what they want the reply to say. Write in your own voice as the assistant. Do NOT send any email yourself, and do not mark anything else done.",
        ...(hasAttachment
          ? [
              "ATTACHMENT: this thread has an attachment (see the snapshot below). The Charm cannot open attachments, so fetch the attachment yourself through the matching mailbox connector (your Gmail connector for a gmail thread, your Outlook connector for an outlook thread) using the external thread id / message id from the snapshot, and surface it to the user in the same main chat discussion: name the file, say what it is, and attach or show its contents there so they can actually use it. If the fetch fails, tell them in that discussion that the thread has an attachment you could not fetch, and name what it appears to be from the email itself.",
            ]
          : []),
        `2. Only after that discussion message has actually been posted, invoke this app's markAgentRequestHandled action (artifact slug: email-charm-app) exactly once with { "requestId": ${inserted.id} }. That marks this handoff handled so the watcher backstop does not post it again.`,
        "3. If you cannot post the discussion message (for example the main chat cannot be reached), do NOT call markAgentRequestHandled: leave the request unhandled so the watcher backstop can retry it.",
        "",
        "Email thread snapshot:",
        `- Request id: ${inserted.id}`,
        `- Thread id: ${args.threadId}`,
        `- External thread id: ${thread?.externalThreadId ?? String(args.threadId)}`,
        `- Sender: ${args.sender}`,
        `- Email address: ${args.emailAddress}`,
        `- Subject: ${args.subject}`,
        `- Mailbox: ${args.mailbox}`,
        `- Has attachment: ${hasAttachment ? "yes" : "no"}`,
        `- Excerpt / preview (thread size is noted at the start when the client supplied it): ${args.preview}`,
        `- Stored excerpt: ${excerpt}`,
        args.draftText
          ? `- Existing draft: ${args.draftText}`
          : "- Existing draft: (none)",
      ].join("\n");
      try {
        await ctx.agent.spawnTask(handoffTask, {
          expectsAction: "markAgentRequestHandled",
          dedupeKey: `email-charm-handoff-${inserted.id}`,
        });
      } catch {
        // Spawn failed: leave the row unhandled for the watcher.
      }
      return { id: inserted.id };
    },
  }),

  listAgentRequests: defineAction({
    description:
      "Lists the unhandled Continue with Muse handoff requests, oldest first, each with its email snapshot and any existing draft.",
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
          threadId: r.threadId,
          externalThreadId: r.externalThreadId,
          sender: r.sender,
          emailAddress: r.emailAddress,
          subject: r.subject,
          mailbox: r.mailbox,
          excerpt: r.excerpt,
          draftText: r.draftText,
          hasAttachment: r.hasAttachment,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  markAgentRequestHandled: defineAction({
    description:
      "Marks one Continue with Muse handoff request as handled so it no longer lists.",
    request: z.object({ requestId: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<{ ok: true }> {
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
