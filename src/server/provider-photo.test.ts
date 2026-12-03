import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { devPhotoUrl, MICROSOFT_PHOTO_URL, providerImage, providerPhotoUrl, sizedPhotoUrl } from "./provider-photo";

const google = "https://lh3.googleusercontent.com/a/ACg8ocExample=s96-c";

beforeEach(() => {
  vi.stubEnv("KALENDR_DEV_OAUTH", "");
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3100");
});
afterEach(() => vi.unstubAllEnvs());

describe("which photo addresses are fetched", () => {
  it("takes Google's picture hosts over https, and Graph's photo of the signed-in person", () => {
    expect(providerPhotoUrl(google)).toBe(google);
    expect(providerPhotoUrl(MICROSOFT_PHOTO_URL)).toBe(MICROSOFT_PHOTO_URL);
  });

  it.each([
    "http://lh3.googleusercontent.com/a",
    "https://googleusercontent.com/a",
    "https://lh3.googleusercontent.com.example.com/a",
    "https://evilgoogleusercontent.com/a",
    "https://lh3.googleusercontent.com:8443/a",
    "https://user:pass@lh3.googleusercontent.com/a",
    "https://graph.microsoft.com/v1.0/users",
    "https://graph.microsoft.com/v1.0/me/messages",
    "https://169.254.169.254/latest/meta-data",
    "data:image/png;base64,AAAA",
    "file:///etc/passwd",
    "not an address",
    `https://lh3.googleusercontent.com/${"a".repeat(600)}`,
  ])("refuses %s", (address) => {
    expect(providerPhotoUrl(address)).toBeNull();
  });

  it("refuses anything that is not text", () => {
    for (const value of [undefined, null, 4, {}]) expect(providerPhotoUrl(value)).toBeNull();
  });

  it("allows the stand-in's one picture only while the stand-in is on", () => {
    const local = "http://localhost:3100/api/dev-oauth/photo";
    expect(devPhotoUrl()).toBeNull();
    expect(providerPhotoUrl(local)).toBeNull();
    vi.stubEnv("KALENDR_DEV_OAUTH", "true");
    expect(providerPhotoUrl(local)).toBe(local);
    expect(providerPhotoUrl("http://localhost:3100/api/health")).toBeNull();
    expect(providerPhotoUrl("http://localhost:9999/api/dev-oauth/photo")).toBeNull();
    vi.stubEnv("BETTER_AUTH_URL", "https://book.example.com");
    expect(providerPhotoUrl("https://book.example.com/api/dev-oauth/photo")).toBeNull();
  });

  it("asks Google for the size the app keeps", () => {
    expect(sizedPhotoUrl(google)).toBe("https://lh3.googleusercontent.com/a/ACg8ocExample=s256-c");
    expect(sizedPhotoUrl("https://lh3.googleusercontent.com/a/plain")).toBe("https://lh3.googleusercontent.com/a/plain");
    expect(sizedPhotoUrl(MICROSOFT_PHOTO_URL)).toBe(MICROSOFT_PHOTO_URL);
  });
});

describe("what staff sign-in maps from a provider profile", () => {
  const profile = { picture: google, name: "Another Name", email: "other@example.com", email_verified: false };

  it("maps the picture and nothing else, so a name or email is never overwritten", () => {
    expect(providerImage("google", profile)).toEqual({ image: google });
  });

  it("maps no picture for a Google profile without a usable one", () => {
    expect(providerImage("google", {})).toEqual({ image: undefined });
    expect(providerImage("google", { picture: "https://example.com/me.png" })).toEqual({ image: undefined });
  });

  it("points Microsoft at Graph, whose sign-in answer has no picture address", () => {
    expect(providerImage("microsoft", { name: "A" })).toEqual({ image: MICROSOFT_PHOTO_URL });
  });

  it("uses the stand-in's picture for either provider", () => {
    vi.stubEnv("KALENDR_DEV_OAUTH", "true");
    const local = devPhotoUrl()!;
    expect(providerImage("microsoft", { picture: local })).toEqual({ image: local });
    expect(providerImage("microsoft", {})).toEqual({ image: undefined });
  });
});
