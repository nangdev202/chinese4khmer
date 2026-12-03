import { z } from "zod";
import { dateRangeQuery, day } from "../../lib/validators.js";

export { dateRangeQuery };
export type DateRangeQuery = z.infer<typeof dateRangeQuery>;

export const dailySchema = z.object({ date: day.optional() });
export type DailyQuery = z.infer<typeof dailySchema>;
