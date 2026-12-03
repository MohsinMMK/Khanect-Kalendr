import { devOAuthEnabled } from "@/server/dev-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A drawn head and shoulders, 96 pixels square. */
const picture =
  "iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAIAAABt+uBvAAABNklEQVR42u3asXHDQAwEQDTkDhy4Iucuzr0odBdS4siBPCIJ8AHuzFWw88njLn6+PuRJAgEgQIAAAQIECJAAAgQIECBAgADJwkD32zegvyLPc1Ggf10WkYouOmcZRReas5iinU6xUXTUqTSKpjplRoAWAErSqTGK1joFRoAArQxUoJNtBAgQIEBDgcp0Uo28IECAAAG6LJC/GCBALopu0oD0YvN7Mc2qbt66wz7IwsxG0coVECBAgAAJoMZAb++fgH4hXs0lgDa4nCsVvWjqmaKdS7FUdNfJNoruNNlMMUYnySgm6WQYxSSaDKYYqXOgUUzVOcoIUD7QsjqHGMVsnf1GMV5npxGgNKBGOnuM4iI6m40AAaoHaqqzzQjQ0UCtdTYYAQJUCTRA51UjQIAAAQIECNBYoAepOAmvmwvNZgAAAABJRU5ErkJggg==";

/** The development stand-in's profile photo: the one address on this machine the worker will download. */
export async function GET(): Promise<Response> {
  if (!devOAuthEnabled()) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(Buffer.from(picture, "base64")), { headers: { "content-type": "image/png", "cache-control": "no-store" } });
}
