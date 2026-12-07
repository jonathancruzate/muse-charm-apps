// Widget: the next upcoming pass at a glance, or the upcoming
// count when there is no single next pass to name. One focal point,
// no scrolling, filled box.

import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { formatWhen, splitPasses } from "./passUtils";
import { widgetId, widgetSize } from "./spaceTarget";

export function Widget() {
  const passesQuery = useQuery({
    queryKey: ["passes"],
    queryFn: () => api.listPasses({}),
  });
  const { upcoming } = splitPasses(passesQuery.data?.passes ?? [], Date.now());
  const next = upcoming[0];

  const isSmall = (widgetSize ?? "small") === "small";
  return (
    <div
      className="flex h-screen w-screen flex-col justify-center"
      style={{
        background: "#000",
        color: "#f5f6fa",
        padding: 18,
        overflow: "hidden",
        boxSizing: "border-box",
        maxWidth: "100%",
      }}
      data-widget={widgetId ?? "default"}
      data-widget-size={widgetSize ?? "small"}
    >
      {passesQuery.isPending ? (
        <p style={{ fontSize: 18, color: "#a7b2c6" }}>Loading…</p>
      ) : next ? (
        <>
          <p
            style={{
              fontSize: 14,
              fontWeight: 600,
              letterSpacing: "0.08em",
              color: "#a7b2c6",
            }}
          >
            NEXT PASS
          </p>
          <p
            className="line-clamp-2"
            style={{
              marginTop: 6,
              fontSize: 21,
              fontWeight: 700,
              lineHeight: 1.25,
              maxWidth: "100%",
              overflow: "hidden",
              overflowWrap: "break-word",
            }}
          >
            {next.title}
          </p>
          <p
            className="line-clamp-1"
            style={{
              marginTop: 4,
              fontSize: 15,
              color: "#a7b2c6",
              maxWidth: "100%",
              overflow: "hidden",
            }}
          >
            {isSmall
              ? formatWhen(next).replace(/^[^,]+, /, "")
              : [formatWhen(next), next.venue].filter(Boolean).join(" · ")}
          </p>
        </>
      ) : (
        <>
          <p style={{ fontSize: 40, fontWeight: 700, lineHeight: 1 }}>0</p>
          <p style={{ marginTop: 6, fontSize: 16, color: "#a7b2c6" }}>
            No passes coming up
          </p>
        </>
      )}
    </div>
  );
}
