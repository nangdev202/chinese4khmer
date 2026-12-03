import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { app } from "../../app.js";
import { prisma } from "../../config/database.js";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GET /api/health", () => {
  it("returns a timestamped healthy status", async () => {
    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe("ok");
    expect(Number.isNaN(Date.parse(response.body.data.timestamp))).toBe(false);
  });

  it("returns a structured 404 for an unknown route", async () => {
    const response = await request(app).get("/api/not-a-route");

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });

  it("returns 400 INVALID_JSON for a malformed request body", async () => {
    const response = await request(app).post("/api/auth/login").set("Content-Type", "application/json").send("{bad json");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_JSON");
  });
});

describe("authentication", () => {
  it("rejects protected routes without a session", async () => {
    for (const path of ["/api/products", "/api/sales", "/api/dashboard", "/api/users"]) {
      const response = await request(app).get(path);
      expect(response.status, path).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHORIZED");
    }
  });

  it("treats an unknown session cookie as signed out", async () => {
    vi.spyOn(prisma.userSession, "findUnique").mockResolvedValue(null);
    const me = await request(app).get("/api/auth/me").set("Cookie", "gms_session=not-a-real-token");
    expect(me.status).toBe(200);
    expect(me.body.data).toBeNull();

    const products = await request(app).get("/api/products").set("Cookie", "gms_session=not-a-real-token");
    expect(products.status).toBe(401);
  });
});

describe("GET /api/health/ready", () => {
  it("returns 200 when the database responds", async () => {
    vi.spyOn(prisma, "$queryRaw").mockResolvedValue([{ "?column?": 1 }] as never);

    const response = await request(app).get("/api/health/ready");

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ status: "ready", database: "up" });
  });

  it("returns 503 when the database is unreachable", async () => {
    vi.spyOn(prisma, "$queryRaw").mockRejectedValue(new Error("connection refused"));

    const response = await request(app).get("/api/health/ready");

    expect(response.status).toBe(503);
    expect(response.body.data).toMatchObject({ status: "unavailable", database: "down" });
  });
});
