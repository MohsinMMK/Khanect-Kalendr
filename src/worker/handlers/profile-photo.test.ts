import { describe, expect, it, vi } from "vitest";

import { maxMediaBytes } from "../../lib/media";
import { downloadPhoto } from "./profile-photo";

const address = "https://lh3.googleusercontent.com/a/example=s256-c";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const answering = (body: BodyInit | null, status = 200) => vi.fn(async () => new Response(body, { status })) as unknown as typeof fetch;

describe("downloading a provider photo", () => {
  it("reads a real picture and its size, following no redirect and giving up in time", async () => {
    const fetchImpl = answering(new Uint8Array(png));
    expect(await downloadPhoto(address, null, fetchImpl)).toMatchObject({ contentType: "image/png", width: 1, height: 1 });
    const [, init] = vi.mocked(fetchImpl).mock.calls[0]!;
    expect(init).toMatchObject({ redirect: "error", headers: {} });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("sends a token only when it is given one", async () => {
    const fetchImpl = answering(new Uint8Array(png));
    await downloadPhoto(address, "graph-token", fetchImpl);
    expect(vi.mocked(fetchImpl).mock.calls[0]![1]).toMatchObject({ headers: { authorization: "Bearer graph-token" } });
  });

  it("refuses a body over the picture limit, whatever it claims to be", async () => {
    const large = new Uint8Array(maxMediaBytes + 1);
    large.set(png);
    expect(await downloadPhoto(address, null, answering(large))).toBe("unusable");
  });

  it("refuses something that is not a picture the app can show", async () => {
    expect(await downloadPhoto(address, null, answering("<svg onload=alert(1)>"))).toBe("unusable");
    expect(await downloadPhoto(address, null, answering("GIF89a"))).toBe("unusable");
    expect(await downloadPhoto(address, null, answering(null))).toBe("unusable");
  });

  it("gives up on a missing photo, and tries again after a busy or broken provider", async () => {
    expect(await downloadPhoto(address, null, answering("", 404))).toBe("unusable");
    expect(await downloadPhoto(address, null, answering("", 401))).toBe("unusable");
    expect(await downloadPhoto(address, null, answering("", 429))).toBe("unavailable");
    expect(await downloadPhoto(address, null, answering("", 503))).toBe("unavailable");
    expect(await downloadPhoto(address, null, vi.fn(async () => { throw new TypeError(`fetch failed: ${address}`); }) as unknown as typeof fetch)).toBe("unavailable");
  });
});
