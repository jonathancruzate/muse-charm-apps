// News widget: the top headlines at a glance. In the small and
// watch boxes the single headline's type is sized to its length so
// the full headline wraps inside the box. Tapping opens News.

import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { widgetId } from "./spaceTarget";
import { WidgetFrame, useWidgetSize } from "./widget-kit";

function WidgetBody() {
  const size = useWidgetSize();
  const stories = useQuery({
    queryKey: ["stories"],
    queryFn: () => api.listStories({}),
  });
  const rows = stories.data?.stories ?? [];
  const count = size === "large" ? 4 : 1;
  const shown = rows.slice(0, count);
  const asOf = stories.data?.asOf
    ? new Date(stories.data.asOf).toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      })
    : null;

  return (
    <div
      data-widget={widgetId ?? "default"}
      style={{
        height: "100%",
        boxSizing: "border-box",
        padding: "4px 12px 4px",
        display: "flex",
        flexDirection: "column",
        gap: 6,
        overflow: "hidden",
        color: "var(--text)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: 8,
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 700 }}>News</span>
        {asOf && (
          <span style={{ fontSize: 11, color: "var(--dim)", whiteSpace: "nowrap" }}>
            As of {asOf}
          </span>
        )}
      </div>
      {stories.isPending ? (
        <p style={{ fontSize: 14, color: "var(--dim)" }}>Loading headlines</p>
      ) : shown.length === 0 ? (
        <p style={{ fontSize: 14, lineHeight: 1.4, color: "var(--dim)" }}>
          No headlines yet. Open News and tap Refresh.
        </p>
      ) : (
        shown.map((s, i) => {
          // Small and watch boxes show one story: size the headline
          // type to the headline's length so the full headline wraps
          // inside the box instead of clipping, and leave the source
          // line out when a headline is long enough to need the room.
          const glance = count === 1 && size !== "medium";
          const len = s.headline.length;
          return (
            <div key={s.id} style={{ minHeight: 0, flexShrink: 0 }}>
              <p
                style={{
                  fontSize: glance
                    ? len <= 110
                      ? 12
                      : 11
                    : count === 1
                      ? 14
                      : i === 0
                        ? 16
                        : 14,
                  fontWeight: i === 0 ? 700 : 600,
                  lineHeight: 1.3,
                  ...(glance
                    ? {}
                    : {
                        display: "-webkit-box",
                        WebkitLineClamp: size === "medium" ? 3 : 2,
                        WebkitBoxOrient: "vertical" as const,
                        overflow: "hidden",
                      }),
                }}
              >
                {s.headline}
              </p>
              {(!glance || len <= 135) && (
                <p style={{ fontSize: 11, color: "var(--dim)", marginTop: 2 }}>
                  {s.source}
                </p>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

export function Widget() {
  return (
    <WidgetFrame>
      <WidgetBody />
    </WidgetFrame>
  );
}
