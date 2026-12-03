import { describe, expect, it } from "vitest";

import { normaliseSocialUrl, parseSocialLinks, socialLinksSchema } from "./social-links";

describe("normaliseSocialUrl", () => {
  it("turns a handle into the platform's https link", () => {
    expect(normaliseSocialUrl("instagram", "@asha.rao")).toEqual({ ok: true, url: "https://www.instagram.com/asha.rao" });
    expect(normaliseSocialUrl("tiktok", "asha")).toEqual({ ok: true, url: "https://www.tiktok.com/@asha" });
    expect(normaliseSocialUrl("whatsapp", "+91 98765 43210")).toEqual({ ok: true, url: "https://wa.me/919876543210" });
    expect(normaliseSocialUrl("snapchat", "asha")).toEqual({ ok: true, url: "https://www.snapchat.com/add/asha" });
  });

  it("keeps a pasted link on the platform's own site", () => {
    expect(normaliseSocialUrl("instagram", "instagram.com/asha")).toEqual({ ok: true, url: "https://instagram.com/asha" });
    expect(normaliseSocialUrl("x", "https://twitter.com/asha")).toEqual({ ok: true, url: "https://twitter.com/asha" });
    expect(normaliseSocialUrl("website", "asha.example.com/about")).toEqual({ ok: true, url: "https://asha.example.com/about" });
  });

  it("refuses other schemes, other sites and plain http", () => {
    expect(normaliseSocialUrl("website", "javascript:alert(1)").ok).toBe(false);
    expect(normaliseSocialUrl("website", "http://example.com").ok).toBe(false);
    expect(normaliseSocialUrl("instagram", "https://evil.example/instagram.com").ok).toBe(false);
    expect(normaliseSocialUrl("instagram", "https://instagram.com.evil.example/x").ok).toBe(false);
    expect(normaliseSocialUrl("website", "https://user:pass@example.com").ok).toBe(false);
    expect(normaliseSocialUrl("whatsapp", "call me").ok).toBe(false);
  });
});

describe("socialLinksSchema", () => {
  it("needs a name for a website link", () => {
    expect(socialLinksSchema.safeParse([{ platform: "website", url: "https://example.com" }]).success).toBe(false);
    expect(socialLinksSchema.parse([{ platform: "website", url: "example.com", label: "Portfolio" }])).toEqual([
      { platform: "website", url: "https://example.com/", label: "Portfolio" },
    ]);
  });

  it("drops stored links that no longer pass on read", () => {
    expect(parseSocialLinks([{ platform: "instagram", url: "https://www.instagram.com/a" }, { platform: "website", url: "javascript:alert(1)", label: "x" }, "junk"])).toEqual([
      { platform: "instagram", url: "https://www.instagram.com/a" },
    ]);
    expect(parseSocialLinks(null)).toEqual([]);
  });
});
