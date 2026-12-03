import { z } from "zod";
import { dateRangeQuery, day } from "../../lib/validators.js";
export { dateRangeQuery };
export const dailySchema = z.object({ date: day.optional() });
//# sourceMappingURL=reports.schema.js.map