import { PERMISSIONS } from "@grocery/shared";
import { Router } from "express";
import { asyncHandler } from "../../lib/async-handler.js";
import { actorOf, bodyOf, idParam } from "../../lib/http.js";
import { idParams } from "../../lib/validators.js";
import { requirePermission } from "../../middlewares/auth.middleware.js";
import { queryOf, validate } from "../../middlewares/validation.middleware.js";
import { openSessions } from "../auth/auth.service.js";
import { createUserSchema, userListSchema, userSchema, type CreateUserInput, type UserInput, type UserListQuery } from "./users.schema.js";
import * as users from "./users.service.js";

export const usersRouter = Router();
usersRouter.use(requirePermission(PERMISSIONS.USERS_MANAGE));

usersRouter.get("/", validate({ query: userListSchema }), asyncHandler(async (request, response) => {
  response.json(await users.listUsers(queryOf<UserListQuery>(request)));
}));
usersRouter.post("/", validate({ body: createUserSchema }), asyncHandler(async (request, response) => {
  response.status(201).json({ data: await users.createUser(bodyOf<CreateUserInput>(request), actorOf(request)) });
}));
usersRouter.patch("/:id", validate({ params: idParams, body: userSchema.partial() }), asyncHandler(async (request, response) => {
  response.json({ data: await users.updateUser(idParam(request), bodyOf<Partial<UserInput>>(request), actorOf(request)) });
}));
usersRouter.delete("/:id", validate({ params: idParams }), asyncHandler(async (request, response) => {
  await users.deleteUser(idParam(request), actorOf(request));
  response.status(204).end();
}));
usersRouter.get("/:id/sessions", validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await openSessions(idParam(request), request.sessionTokenHash) });
}));
usersRouter.post("/:id/logout", validate({ params: idParams }), asyncHandler(async (request, response) => {
  response.json({ data: await users.signOutEverywhere(idParam(request), actorOf(request), request.sessionTokenHash) });
}));
