// Ordering and display helpers for the conversation snapshot.
//
// The source's `lastLabel` strings look like "Dec 5, 9:36 PM ET" —
// all from Oct to Dec of the same season, so a month/day/time key
// sorts them correctly newest-first.

import { CONVERSATIONS, type Conversation } from "./conversations";

const MONTHS: Record<string, number> = {
  Jan: 0,
  Feb: 1,
  Mar: 2,
  Apr: 3,
  May: 4,
  Jun: 5,
  Jul: 6,
  Aug: 7,
  Sep: 8,
  Oct: 9,
  Nov: 10,
  Dec: 11,
};

function lastTime(c: Conversation): number {
  const m = /^([A-Z][a-z]{2}) (\d{1,2}), (\d{1,2}):(\d{2}) (AM|PM)/.exec(
    c.lastLabel,
  );
  if (!m) return 0;
  const month = MONTHS[m[1] ?? ""] ?? 0;
  const day = Number(m[2] ?? 0);
  let hour = Number(m[3] ?? 0) % 12;
  if (m[5] === "PM") hour += 12;
  const minute = Number(m[4] ?? 0);
  return ((month * 31 + day) * 24 + hour) * 60 + minute;
}

/** All conversations, one row per contact or group, newest first. */
export const SORTED_CONVERSATIONS: Conversation[] = [...CONVERSATIONS].sort(
  (a, b) => lastTime(b) - lastTime(a),
);

export const NEEDS_REPLY: Conversation[] = SORTED_CONVERSATIONS.filter(
  (c) => c.kind === "Needs a reply",
);

/** "Dec 5, 9:36 PM ET" -> "Dec 5, 9:36 PM" */
export function shortTime(lastLabel: string): string {
  return lastLabel.replace(/ ET$/, "");
}

export function channelLabel(c: Conversation): string {
  return c.channels.join(" · ");
}

/** The snapshot's raw newest timestamp, e.g. "Dec 5, 9:36 PM ET". */
export const SNAPSHOT_AS_OF_RAW: string =
  SORTED_CONVERSATIONS[0]?.lastLabel ?? "";

/**
 * Quiet as-of line derived from the data itself (the newest
 * conversation's timestamp), so it stays truthful after future
 * snapshot updates: "As of Dec 5, 9:36 PM".
 */
export const AS_OF_LABEL: string = SNAPSHOT_AS_OF_RAW
  ? `As of ${shortTime(SNAPSHOT_AS_OF_RAW)}`
  : "As of unknown date";

export function initials(name: string): string {
  const clean = name.replace(/^u\//, "");
  const parts = clean.split(/\s+/).filter(Boolean);
  const first = parts[0]?.charAt(0) ?? "?";
  const second = parts.length > 1 ? (parts[1]?.charAt(0) ?? "") : "";
  return (first + second).toUpperCase();
}
