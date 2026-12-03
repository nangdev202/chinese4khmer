import { currentUserId } from "../middlewares/auth.middleware.js";
export const actorOf = (request) => ({ userId: currentUserId(request), ip: request.ip ?? null });
/** The `:id` route param after `validate({ params: idParams })` parsed it to a bigint. */
export const idParam = (request) => request.params.id;
/** The request body after `validate({ body })` parsed it. */
export const bodyOf = (request) => request.body;
//# sourceMappingURL=http.js.map