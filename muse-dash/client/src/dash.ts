// Shared Dash helpers for the Charm app and its widget views: payload types
// (derived from the server actions), the local thumbnail map (the app is
// self-contained, so item images are its own bundled assets, matched by
// file name against the payload's thumb paths), and status metadata.

import type { ApiResponse } from "./api";
import type { api } from "./api";

// Template placeholder: the original app bundled personal photos as item
// thumbnails. This template ships a single neutral placeholder image instead.
// Add your own images to ./assets/ and extend THUMBS below to use them.
import placeholder from "./assets/placeholder.png";

export type DashState = NonNullable<ApiResponse<typeof api, "getState">["state"]>;
export type DashItem = DashState["groups"][number]["items"][number];
export type DashModule = DashState["modules"][number];

export interface ItemRef {
  item: DashItem;
  area: string;
}

const THUMBS: Record<string, string> = {
  "placeholder.png": placeholder,
};

/** Resolves a payload thumb path ("assets/placeholder.png") to the bundled
 *  asset with the same file name. Any thumb set on an item falls back to the
 *  placeholder in this template, so sample items render with an image
 *  without shipping any personal photos. */
export function thumbUrl(thumb: string | undefined): string | null {
  if (!thumb) return null;
  const base = thumb.split("/").pop() ?? "";
  return THUMBS[base] ?? placeholder;
}

export const STATUS_ORDER = ["needs_you", "working", "watching", "waiting"] as const;

export const STATUS_LABELS: Record<string, string> = {
  needs_you: "Needs you",
  working: "Working",
  watching: "Watching",
  waiting: "Waiting",
};

export function allItems(state: DashState): ItemRef[] {
  return state.groups.flatMap((group) =>
    group.items.map((item) => ({ item, area: group.area })),
  );
}

export function needsYouItems(state: DashState): ItemRef[] {
  return allItems(state).filter((ref) => ref.item.status === "needs_you");
}

export function statusCounts(state: DashState): Record<string, number> {
  const counts: Record<string, number> = {
    needs_you: 0,
    working: 0,
    watching: 0,
    waiting: 0,
  };
  for (const ref of allItems(state)) {
    counts[ref.item.status] = (counts[ref.item.status] ?? 0) + 1;
  }
  return counts;
}
