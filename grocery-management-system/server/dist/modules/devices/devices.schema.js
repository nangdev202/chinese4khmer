import { SYNC_STATUSES } from "@grocery/shared";
import { z } from "zod";
import { paginationQuerySchema } from "../../lib/pagination.js";
import { booleanQuery, optionalId } from "../../lib/validators.js";
export const deviceUpdateSchema = z.object({ name: z.string().trim().min(1).max(120).optional(), isActive: z.boolean().optional() });
export const syncOperationListSchema = paginationQuerySchema.extend({
    deviceId: optionalId("device"),
    status: z.enum(SYNC_STATUSES).optional(),
    /** Only operations that need a look: rejected, conflicting, or applied with a warning. */
    issues: booleanQuery,
});
//# sourceMappingURL=devices.schema.js.map