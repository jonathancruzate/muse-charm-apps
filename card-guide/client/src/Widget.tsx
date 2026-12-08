import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { widgetId, widgetSize } from "./spaceTarget";

const GLANCE_ORDER = ["Groceries", "Dining", "Entertainment", "Everything else"];
const GLANCE_CARD_LABEL: Record<string, string> = {
  Groceries: "Sample Freedom Card",
  Dining: "Sample Cashback Card",
  Entertainment: "Sample Cashback Card",
  "Everything else": "Sample Everyday Card",
};

export function Widget() {
  const guide = useQuery({
    queryKey: ["guide"],
    queryFn: () => api.getGuide({}),
  });

  const data = guide.data;
  const glance = data
    ? GLANCE_ORDER.map((name) => data.categories.find((c) => c.name === name)).filter(
        (c) => c != null,
      )
    : [];
  const shown = widgetSize === "large" ? glance : glance.slice(0, 2);

  return (
    <div
      className="flex h-screen w-screen flex-col"
      style={{ background: "#000000", color: "#f5f6fa", padding: 12, gap: 8 }}
      data-widget={widgetId ?? "default"}
      data-widget-size={widgetSize ?? "small"}
    >
      {guide.isPending || !data?.seeded ? (
        <p style={{ fontSize: 14 }}>Loading…</p>
      ) : (
        shown.map((cat) => (
          <div
            key={cat.id}
            className="flex items-center justify-between"
            style={{
              background: "#2c2c2c",
              borderRadius: 16,
              padding: "10px 12px",
              gap: 8,
            }}
          >
            <span className="min-w-0">
              <span className="block font-semibold" style={{ fontSize: 15, lineHeight: 1.25 }}>
                {cat.name}
              </span>
              <span className="block" style={{ fontSize: 14, color: "#b9bec6", lineHeight: 1.25 }}>
                {GLANCE_CARD_LABEL[cat.name] ?? cat.cardRef}
              </span>
            </span>
            <span className="shrink-0 font-bold" style={{ fontSize: 18 }}>
              {cat.pct}
            </span>
          </div>
        ))
      )}
    </div>
  );
}
