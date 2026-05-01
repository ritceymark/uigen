import { describe, test, expect, vi, beforeEach } from "vitest";
import { jwtVerify } from "jose";

vi.mock("server-only", () => ({}));

const { mockSet, mockGet, mockDelete } = vi.hoisted(() => ({
  mockSet: vi.fn(),
  mockGet: vi.fn(),
  mockDelete: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(() =>
    Promise.resolve({
      set: mockSet,
      get: mockGet,
      delete: mockDelete,
    })
  ),
}));

import { createSession } from "@/lib/auth";

const JWT_SECRET = new TextEncoder().encode("development-secret-key");
const COOKIE_NAME = "auth-token";

describe("createSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("sets an auth-token cookie", async () => {
    await createSession("user-1", "user@example.com");

    expect(mockSet).toHaveBeenCalledOnce();
    expect(mockSet.mock.calls[0][0]).toBe(COOKIE_NAME);
  });

  test("JWT payload contains userId and email", async () => {
    await createSession("user-1", "user@example.com");

    const token: string = mockSet.mock.calls[0][1];
    const { payload } = await jwtVerify(token, JWT_SECRET);

    expect(payload.userId).toBe("user-1");
    expect(payload.email).toBe("user@example.com");
  });

  test("JWT is signed with HS256", async () => {
    await createSession("user-1", "user@example.com");

    const token: string = mockSet.mock.calls[0][1];
    const parts = token.split(".");
    const header = JSON.parse(atob(parts[0]));

    expect(header.alg).toBe("HS256");
  });

  test("JWT expires in 7 days", async () => {
    const before = Date.now();
    await createSession("user-1", "user@example.com");
    const after = Date.now();

    const token: string = mockSet.mock.calls[0][1];
    const { payload } = await jwtVerify(token, JWT_SECRET);

    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    expect(payload.exp! * 1000).toBeGreaterThanOrEqual(before + sevenDaysMs - 1000);
    expect(payload.exp! * 1000).toBeLessThanOrEqual(after + sevenDaysMs + 1000);
  });

  test("cookie expires in approximately 7 days", async () => {
    const before = Date.now();
    await createSession("user-1", "user@example.com");
    const after = Date.now();

    const options = mockSet.mock.calls[0][2];
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    expect(options.expires.getTime()).toBeGreaterThanOrEqual(before + sevenDaysMs - 1000);
    expect(options.expires.getTime()).toBeLessThanOrEqual(after + sevenDaysMs + 1000);
  });

  test("cookie is httpOnly", async () => {
    await createSession("user-1", "user@example.com");

    const options = mockSet.mock.calls[0][2];
    expect(options.httpOnly).toBe(true);
  });

  test("cookie sameSite is lax", async () => {
    await createSession("user-1", "user@example.com");

    const options = mockSet.mock.calls[0][2];
    expect(options.sameSite).toBe("lax");
  });

  test("cookie path is /", async () => {
    await createSession("user-1", "user@example.com");

    const options = mockSet.mock.calls[0][2];
    expect(options.path).toBe("/");
  });

  test("cookie is not secure outside production", async () => {
    await createSession("user-1", "user@example.com");

    const options = mockSet.mock.calls[0][2];
    expect(options.secure).toBe(false);
  });

  test("cookie is secure in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await createSession("user-1", "user@example.com");

    const options = mockSet.mock.calls[0][2];
    expect(options.secure).toBe(true);

    vi.unstubAllEnvs();
  });
});
