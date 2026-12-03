/**
 * The profile photo Google or Microsoft offers for a person. Pure rules with no "server-only" import, because the web
 * app decides which address to keep and the worker checks it again before downloading it.
 *
 * Only two kinds of address are ever fetched: Google's picture hosts, and Microsoft Graph's photo of the signed-in
 * person. The development stand-in adds one path on this machine. Everything else is refused, so a stored address
 * can never point the worker somewhere of someone's choosing.
 */
import { devOAuthEnabled } from "./dev-oauth";
import { appOrigin } from "./env";

/** Queued when a person's login first learns a photo; the worker copies it into the business's own storage. */
export const PROVIDER_PHOTO_EVENT = "profile.photo.import";

/** Microsoft puts no picture address in its sign-in answer: Graph serves the photo to the person's own access token. */
export const MICROSOFT_PHOTO_URL = "https://graph.microsoft.com/v1.0/me/photos/240x240/$value";

const DEV_PHOTO_PATH = "/api/dev-oauth/photo";

/** Long enough for any real picture address, short enough to ride in the sign-up cookie. */
const MAX_PHOTO_URL = 600;

/** The picture size asked of Google, which serves 96 pixels unless told otherwise. */
const GOOGLE_SIZE = "=s256-c";

/** The address of the stand-in's picture, only while the stand-in is on. */
export function devPhotoUrl(): string | null {
  return devOAuthEnabled() ? new URL(DEV_PHOTO_PATH, appOrigin()).toString() : null;
}

const isGooglePictureHost = (url: URL): boolean => url.protocol === "https:" && url.port === "" && url.hostname.endsWith(".googleusercontent.com");

/** The address as it may be stored and downloaded, or null when it is not one we fetch. */
export function providerPhotoUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > MAX_PHOTO_URL || !URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.username || url.password) return null;
  if (isGooglePictureHost(url) || url.href === MICROSOFT_PHOTO_URL || url.href === devPhotoUrl()) return url.href;
  return null;
}

/** The same picture at the size the app keeps. Addresses without Google's size ending are left alone. */
export function sizedPhotoUrl(address: string): string {
  return isGooglePictureHost(new URL(address)) ? address.replace(/=s\d+(-c)?$/, GOOGLE_SIZE) : address;
}

/**
 * What Better Auth's `mapProfileToUser` returns for staff sign-in: the picture's address and nothing else, so a
 * provider can never rename a person or move their email.
 */
export function providerImage(provider: "google" | "microsoft", profile: object): { image: string | undefined } {
  if (provider === "microsoft" && !devOAuthEnabled()) return { image: MICROSOFT_PHOTO_URL };
  const picture = "picture" in profile ? profile.picture : undefined;
  return { image: providerPhotoUrl(picture) ?? undefined };
}
