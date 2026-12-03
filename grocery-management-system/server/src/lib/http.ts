import type { Request } from "express";
import { currentUserId } from "../middlewares/auth.middleware.js";

/** Who is acting, passed from routes into services for auditing and ownership checks. */
export type Actor = { userId: bigint; ip: string | null };

export const actorOf = (request: Request): Actor => ({ userId: currentUserId(request), ip: request.ip ?? null });

/** The `:id` route param after `validate({ params: idParams })` parsed it to a bigint. */
export const idParam = (request: Request) => (request.params as unknown as { id: bigint }).id;

/** The request body after `validate({ body })` parsed it. */
export const bodyOf = <T>(request: Request) => request.body as T;
