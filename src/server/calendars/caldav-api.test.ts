import { describe, expect, it, vi } from "vitest";

import { createTsdavApi } from "./caldav-api";

const connect = vi.fn();
vi.mock("tsdav", () => ({ createDAVClient: (...args: unknown[]) => connect(...args) }));

const api = createTsdavApi({ kind: "caldav", provider: "apple", serverUrl: "https://caldav.icloud.com", username: "me@icloud.com", appPassword: "abcd-efgh-ijkl-mnop" });
const failing = (message: string) => {
  connect.mockRejectedValueOnce(new Error(message));
  return api.listCalendars().catch((error: unknown) => error);
};

describe("iCloud sign-in failures, as tsdav words them", () => {
  it("reads a 401 as a refused sign-in", async () => {
    await expect(failing("Invalid credentials: PROPFIND https://caldav.icloud.com/ returned 401 Unauthorized")).resolves.toMatchObject({ kind: "revoked", status: 401 });
  });

  it("reads a 403 as blocked access", async () => {
    await expect(failing("serviceDiscovery: PROPFIND returned 403 Forbidden")).resolves.toMatchObject({ kind: "invalid", status: 403 });
  });

  it("does not mistake a calendar address containing 401 for a refusal", async () => {
    await expect(failing("PROPFIND https://p42-caldav.icloud.com/17401403/calendars/ failed: socket hang up")).resolves.toMatchObject({ kind: "transient" });
  });
});
