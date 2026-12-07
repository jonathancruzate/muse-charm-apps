// Widget: the needs-reply glance. One focal point (the count),
// the newest conversation's name, no scrolling, filled box.

import { NEEDS_REPLY, SORTED_CONVERSATIONS, channelLabel } from "./convUtils";
import { widgetId, widgetSize } from "./spaceTarget";

export function Widget() {
  const top = SORTED_CONVERSATIONS[0];
  return (
    <div
      className="flex h-screen w-screen flex-col justify-center"
      style={{
        background: "#000",
        color: "#f5f6fa",
        padding: 18,
        overflow: "hidden",
      }}
      data-widget={widgetId ?? "default"}
      data-widget-size={widgetSize ?? "small"}
    >
      <p style={{ fontSize: 44, fontWeight: 700, lineHeight: 1 }}>
        {NEEDS_REPLY.length}
      </p>
      <p style={{ marginTop: 4, fontSize: 16, color: "#a7b2c6" }}>
        need a reply
      </p>
      {top ? (
        <p
          className="line-clamp-2"
          style={{ marginTop: 8, fontSize: 15, lineHeight: 1.3 }}
        >
          Latest: {top.name} · {channelLabel(top)}
        </p>
      ) : null}
    </div>
  );
}
