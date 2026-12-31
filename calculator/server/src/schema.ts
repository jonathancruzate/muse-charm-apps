import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const calculations = sqliteTable("calculations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  expression: text("expression").notNull(),
  result: text("result").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
