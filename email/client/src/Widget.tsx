// Widget: the unread count at a glance, with the newest email's
// sender and subject when there is room. One focal point, no
// scrolling, filled box.

import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { widgetId, widgetSize } from "./spaceTarget";

export function Widget() {
  const inboxQuery = useQuery({
    queryKey: ["inbox"],
    queryFn: () => api.getInbox({}),
  });
  const inbox = inboxQuery.data;
  const top = inbox?.threads[0];
  const large = widgetSize === "large" || widgetSize === "medium";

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
      {inboxQuery.isPending ? (
        <p style={{ fontSize: 18, color: "#b9bec6" }}>Loading…</p>
      ) : inbox && inbox.threads.length > 0 ? (
        <>
          <p style={{ fontSize: 44, fontWeight: 700, lineHeight: 1 }}>
            {inbox.totals.totalUnreadLabel}
          </p>
          <p style={{ marginTop: 4, fontSize: 16, color: "#b9bec6" }}>
            unread
          </p>
          {large && top && (
            <>
              <p
                className="line-clamp-1"
                style={{ marginTop: 10, fontSize: 17, fontWeight: 600 }}
              >
                {top.senderName}
              </p>
              <p
                className="line-clamp-1"
                style={{ fontSize: 15, color: "#b9bec6", lineHeight: 1.3 }}
              >
                {top.subject}
              </p>
            </>
          )}
        </>
      ) : (
        <>
          <p style={{ fontSize: 40, fontWeight: 700, lineHeight: 1 }}>0</p>
          <p style={{ marginTop: 6, fontSize: 16, color: "#b9bec6" }}>
            No mail loaded
          </p>
        </>
      )}
    </div>
  );
}
