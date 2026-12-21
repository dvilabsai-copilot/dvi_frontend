import { afterEach, describe, expect, it, vi } from "vitest";
import { api, clearImpersonationBrowserState, clearToken, getImpersonationBrowserUser, isImpersonationBrowserSession, setImpersonationBrowserState, setToken } from "@/lib/api";
import { getAuthenticatedRoleId, getAuthenticatedUser } from "@/services/accessControl";
import { login, sendLoginEmailOtp, verifyLoginEmailOtp } from "@/services/auth";

function token(payload: Record<string, unknown>) {
  const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=/g, "");
  return `${encode({ alg: "none", typ: "JWT" })}.${encode(payload)}.signature`;
}

describe("impersonation browser session isolation", () => {
  const preview = "itineraries/17/manual-ai-fit/routes/8/preview";
  const staff = { sub: "32", roleID: 3, staffId: 9 };
  const loginAs = { sub: "22", roleID: 3, staffId: 7, isImpersonating: true };

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    clearToken();
    clearImpersonationBrowserState();
  });

  it.each(["password", "email OTP"])("uses direct staff credentials for AI preview after %s login", async method => {
    setToken(token({ sub: "1", roleID: 1 }));
    setImpersonationBrowserState(loginAs);
    const accessToken = token(staff);
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ accessToken }))
      .mockImplementation(async () => Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetch);
    if (method === "password") await login("staff@example.test", "fixture");
    else await verifyLoginEmailOtp("staff@example.test", "123456");
    expect(isImpersonationBrowserSession()).toBe(false);
    expect(getImpersonationBrowserUser()).toBeNull();
    expect(getAuthenticatedUser()).toMatchObject(staff);
    for (let i = 0; i < 2; i++) {
      await api(preview, { method: "POST", body: { selectedHotspotId: 66 } });
      const [, options] = fetch.mock.lastCall!;
      expect(options.headers.Authorization).toBe("Bearer " + accessToken);
      expect(options.credentials).not.toBe("include");
    }
  });

  it("keeps Login As restricted through a failed login, an OTP request, and a token change in another tab", async () => {
    setImpersonationBrowserState(loginAs);
    setToken(token(staff));
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ message: "Invalid login" }, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ sent: true }))
      .mockResolvedValueOnce(Response.json({ accessToken: "" }))
      .mockResolvedValueOnce(Response.json({ message: "Forbidden" }, { status: 403 }));
    vi.stubGlobal("fetch", fetch);
    await expect(login("staff@example.test", "wrong")).rejects.toMatchObject({ status: 401 });
    await sendLoginEmailOtp("staff@example.test");
    await verifyLoginEmailOtp("staff@example.test", "000000");
    await expect(api(preview, { method: "POST" })).rejects.toMatchObject({ status: 403 });
    expect(fetch.mock.lastCall![1].headers.Authorization).toBeUndefined();
    expect(fetch.mock.lastCall![1].credentials).toBe("include");
    expect(getAuthenticatedUser()).toEqual(loginAs);
  });

  it("restores the normal API origin after signing in from a reloaded Login As tab", async () => {
    setImpersonationBrowserState(loginAs);
    vi.stubEnv("VITE_API_DVI_BASE_URL", "https://normal.example.test");
    vi.stubEnv("VITE_IMPERSONATION_API_BASE_URL", "https://isolated.example.test");
    vi.resetModules();
    const client = await import("@/lib/api");
    expect(client.API_BASE_URL).toBe("https://isolated.example.test/api/v1");
    const auth = await import("@/services/auth");
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ accessToken: token(staff) }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetch);
    await auth.login("staff@example.test", "fixture");
    await client.api(preview, { method: "POST" });
    expect(fetch.mock.lastCall![0]).toBe("https://normal.example.test/api/v1/" + preview);
    expect(client.API_BASE_URL).toBe("https://normal.example.test/api/v1");
  });

  it("keeps the normal ADMIN token untouched while storing only safe target metadata", () => {
    const adminToken = token({ sub: "1", roleID: 1 });
    setToken(adminToken);
    setImpersonationBrowserState({ sub: "2", roleID: 4, name: "Agent", isImpersonating: true });

    expect(localStorage.getItem("accessToken")).toBe(adminToken);
    expect(getImpersonationBrowserUser()).toMatchObject({ sub: "2", roleID: 4 });
    expect(getAuthenticatedUser()).toMatchObject({ sub: "2", roleID: 4, isImpersonating: true });
  });

  it("does not expose Login As identity to a non-ADMIN role", () => {
    setToken(token({ sub: "3", roleID: 4 }));
    expect(getAuthenticatedRoleId()).toBe(4);
    expect(getImpersonationBrowserUser()).toBeNull();
  });
});
