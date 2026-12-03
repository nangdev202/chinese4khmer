import { Prisma } from "@prisma/client";
import type { Category } from "@grocery/shared";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../../app.js";
import { HttpError } from "../../lib/http-error.js";
import * as service from "./categories.service.js";

vi.mock("./categories.service.js");

// Stand in for a signed-in admin so these tests exercise routing and validation only.
vi.mock("../../middlewares/auth.middleware.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../middlewares/auth.middleware.js")>();
  const { ALL_PERMISSIONS } = await import("@grocery/shared");
  return {
    ...original,
    requireAuthentication: (request: Express.Request, _response: unknown, next: () => void) => {
      request.user = { id: "u1", email: "admin@test", firstName: "A", lastName: "B", role: "Admin", permissions: ALL_PERMISSIONS };
      next();
    },
  };
});

const produce: Category = {
  id: "cat_1",
  name: "Produce",
  description: "Fresh fruit and vegetables",
  isActive: true,
  productCount: 3,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("GET /api/categories", () => {
  it("applies pagination defaults and returns the list with meta", async () => {
    vi.mocked(service.listCategories).mockResolvedValue({
      data: [produce],
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });

    const response = await request(app).get("/api/categories?search=prod");

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([produce]);
    expect(service.listCategories).toHaveBeenCalledWith({ page: 1, pageSize: 20, search: "prod", status: "all" });
  });

  it("rejects an out-of-range page size", async () => {
    const response = await request(app).get("/api/categories?pageSize=1000");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(service.listCategories).not.toHaveBeenCalled();
  });
});

describe("POST /api/categories", () => {
  it("trims input and creates the category", async () => {
    vi.mocked(service.createCategory).mockResolvedValue(produce);

    const response = await request(app).post("/api/categories").send({ name: "  Produce  ", description: "" });

    expect(response.status).toBe(201);
    expect(service.createCategory).toHaveBeenCalledWith({ name: "Produce", description: null });
  });

  it("returns 400 with field details when the name is missing", async () => {
    const response = await request(app).post("/api/categories").send({ description: "No name" });

    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(["name"]);
  });

  it("maps a unique constraint violation to 409 DUPLICATE", async () => {
    vi.mocked(service.createCategory).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
        meta: { target: ["name"] },
      }),
    );

    const response = await request(app).post("/api/categories").send({ name: "Produce" });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({ code: "DUPLICATE", message: "A record with this name already exists" });
  });
});

describe("PATCH /api/categories/:id", () => {
  it("rejects an empty update", async () => {
    const response = await request(app).patch("/api/categories/cat_1").send({});

    expect(response.status).toBe(400);
    expect(service.updateCategory).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/categories/:id", () => {
  it("returns 204 on success", async () => {
    vi.mocked(service.deleteCategory).mockResolvedValue(undefined);

    const response = await request(app).delete("/api/categories/cat_1");

    expect(response.status).toBe(204);
  });

  it("passes through service HttpErrors such as CATEGORY_IN_USE", async () => {
    vi.mocked(service.deleteCategory).mockRejectedValue(HttpError.conflict("Produce has 3 product(s)", "CATEGORY_IN_USE"));

    const response = await request(app).delete("/api/categories/cat_1");

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("CATEGORY_IN_USE");
  });
});
