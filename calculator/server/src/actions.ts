import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { desc, lt, sql } from "drizzle-orm";
import * as schema from "./schema";

const MAX_HISTORY = 50;

const historyItem = z.object({
  id: z.number(),
  expression: z.string(),
  result: z.string(),
  created_at: z.string(),
});

export const Actions = {
  listHistory: defineAction({
    description:
      "Lists the calculator's saved calculation history, newest first.",
    request: z.object({
      limit: z.number().int().positive().max(50).default(50),
    }),
    response: z.object({
      items: z.array(historyItem),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.calculations)
        .orderBy(desc(schema.calculations.id))
        .limit(args.limit);
      return {
        items: rows.map((row) => ({
          id: row.id,
          expression: row.expression,
          result: row.result,
          created_at: row.createdAt.toISOString(),
        })),
      };
    },
  }),

  addHistory: defineAction({
    description:
      "Saves one completed calculation to the history, keeping only the most recent 50.",
    request: z.object({
      expression: z.string().min(1).max(120),
      result: z.string().min(1).max(60),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const inserted = await db
        .insert(schema.calculations)
        .values({ expression: args.expression, result: args.result })
        .returning({ id: schema.calculations.id });
      const row = inserted[0];
      if (!row) {
        throw new Error("addHistory: insert returned no rows");
      }
      // Prune anything older than the most recent MAX_HISTORY rows.
      const cutoff = await db
        .select({ id: schema.calculations.id })
        .from(schema.calculations)
        .orderBy(desc(schema.calculations.id))
        .limit(1)
        .offset(MAX_HISTORY - 1);
      const cutoffRow = cutoff[0];
      if (cutoffRow) {
        await db
          .delete(schema.calculations)
          .where(lt(schema.calculations.id, cutoffRow.id));
      }
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  clearHistory: defineAction({
    description: "Deletes every saved calculation from the history.",
    request: z.object({}),
    response: z.object({ deleted: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const before = await db
        .select({ count: sql<number>`count(*)` })
        .from(schema.calculations);
      const count = before[0]?.count ?? 0;
      if (count > 0) {
        await db.delete(schema.calculations);
      }
      ctx.invalidateQueries();
      return { deleted: count };
    },
  }),
} satisfies ActionsModule;
