// Home-screen widget: the most recent calculation at a glance, with the
// next few history entries as rows on medium and large. Tapping opens the
// Calculator Space, where the keypad lives.

import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { widgetId } from "./spaceTarget";
import { Glance, WidgetFrame } from "./widget-kit";

export function Widget() {
  const history = useQuery({
    queryKey: ["history"],
    queryFn: () => api.listHistory({ limit: 6 }),
  });
  const items = history.data?.items ?? [];
  const latest = items[0];

  return (
    <WidgetFrame surface>
      <div data-widget={widgetId ?? "default"} style={{ display: "contents" }}>
        <Glance
          label="Calculator"
          value={latest ? latest.result : "0"}
          caption={
            history.isPending
              ? "Loading history"
              : latest
                ? latest.expression
                : "Tap to calculate"
          }
          rows={items.slice(1).map((item) => ({
            id: String(item.id),
            title: item.expression,
            detail: item.result,
          }))}
        />
      </div>
    </WidgetFrame>
  );
}
