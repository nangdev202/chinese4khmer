import type { RequestHandler } from "express";

export const requireAuthentication: RequestHandler = (_request, response) => {
  response.status(501).json({
    error: {
      code: "AUTH_NOT_CONFIGURED",
      message: "Authentication has not been configured yet",
    },
  });
};
