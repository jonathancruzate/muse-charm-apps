// Shared pass helpers for the app and the widget: ordering and
// date formatting. A pass counts as past once it is marked used, or
// four hours after its start time (a 7:30 PM movie is still usable
// at 9 PM, but not the next morning).

import { api, type ApiResponse } from "./api";

export type Pass = ApiResponse<typeof api, "listPasses">["passes"][number];

const PAST_GRACE_MS = 4 * 60 * 60 * 1000;

export function isPastPass(pass: Pass, now: number): boolean {
  if (pass.usedAt) return true;
  if (!pass.eventAt) return false;
  return new Date(pass.eventAt).getTime() + PAST_GRACE_MS < now;
}

export function splitPasses(
  passes: Pass[],
  now: number,
): { upcoming: Pass[]; past: Pass[] } {
  const upcoming = passes
    .filter((p) => !isPastPass(p, now))
    .sort((a, b) => {
      const at = a.eventAt ? new Date(a.eventAt).getTime() : Number.POSITIVE_INFINITY;
      const bt = b.eventAt ? new Date(b.eventAt).getTime() : Number.POSITIVE_INFINITY;
      if (at !== bt) return at - bt;
      return b.id - a.id;
    });
  const past = passes
    .filter((p) => isPastPass(p, now))
    .sort((a, b) => {
      const at = new Date(a.usedAt ?? a.eventAt ?? a.createdAt).getTime();
      const bt = new Date(b.usedAt ?? b.eventAt ?? b.createdAt).getTime();
      return bt - at;
    });
  return { upcoming, past };
}

const dateFmt = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
});
const timeFmt = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

/** "Fri, Dec 12 · 7:30 PM", or "Any time" for undated passes. */
export function formatWhen(pass: Pass): string {
  if (!pass.eventAt) return "Any time";
  const d = new Date(pass.eventAt);
  return `${dateFmt.format(d)} · ${timeFmt.format(d)}`;
}
