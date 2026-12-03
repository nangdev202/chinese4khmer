import type { RequestHandler } from "express";

export function requirePermission(_permission: string): RequestHandler {
  return (_request, response) => {
    response.status(501).json({
      error: {
        code: "PERMISSIONS_NOT_CONFIGURED",
        message: "Role permissions have not been configured yet",
      },
    });
  };
}
