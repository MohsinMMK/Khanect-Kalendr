import { z } from "zod";

/**
 * Social and other profile links for a business or a person on its team.
 *
 * Only plain https links to the platform's own site are stored. On a phone those links open the platform's
 * app when it is installed (iOS Universal Links, Android App Links) and the website otherwise; on a computer
 * they open the website. No app-only schemes (instagram://, intent://) are used: they fail when the app is
 * missing and cannot be checked safely.
 */

export const socialPlatformIds = [
  "instagram",
  "facebook",
  "x",
  "threads",
  "tiktok",
  "youtube",
  "snapchat",
  "whatsapp",
  "telegram",
  "linkedin",
  "pinterest",
  "website",
] as const;

export type SocialPlatformId = (typeof socialPlatformIds)[number];

export interface SocialPlatform {
  id: SocialPlatformId;
  name: string;
  /** Hosts a link may point at, without "www.". Empty for "website", which takes any https link. */
  hosts: string[];
  /** What to type, shown in the empty field. */
  placeholder: string;
  /** Builds the full link from a bare handle or number. */
  fromHandle?: (handle: string) => string;
}

const handle = (value: string) => value.trim().replace(/^@+/, "");

export const socialPlatforms: Record<SocialPlatformId, SocialPlatform> = {
  instagram: { id: "instagram", name: "Instagram", hosts: ["instagram.com", "instagr.am"], placeholder: "@yourname or instagram.com/yourname", fromHandle: (value) => `https://www.instagram.com/${handle(value)}` },
  facebook: { id: "facebook", name: "Facebook", hosts: ["facebook.com", "fb.com", "fb.me", "m.facebook.com"], placeholder: "facebook.com/yourpage", fromHandle: (value) => `https://www.facebook.com/${handle(value)}` },
  x: { id: "x", name: "X (Twitter)", hosts: ["x.com", "twitter.com"], placeholder: "@yourname or x.com/yourname", fromHandle: (value) => `https://x.com/${handle(value)}` },
  threads: { id: "threads", name: "Threads", hosts: ["threads.com", "threads.net"], placeholder: "@yourname", fromHandle: (value) => `https://www.threads.com/@${handle(value)}` },
  tiktok: { id: "tiktok", name: "TikTok", hosts: ["tiktok.com"], placeholder: "@yourname", fromHandle: (value) => `https://www.tiktok.com/@${handle(value)}` },
  youtube: { id: "youtube", name: "YouTube", hosts: ["youtube.com", "youtu.be", "m.youtube.com"], placeholder: "@yourchannel or youtube.com/@yourchannel", fromHandle: (value) => `https://www.youtube.com/@${handle(value)}` },
  snapchat: { id: "snapchat", name: "Snapchat", hosts: ["snapchat.com"], placeholder: "Your Snapchat username", fromHandle: (value) => `https://www.snapchat.com/add/${handle(value)}` },
  whatsapp: { id: "whatsapp", name: "WhatsApp", hosts: ["wa.me", "whatsapp.com", "api.whatsapp.com", "chat.whatsapp.com"], placeholder: "Number with country code, like +91 98765 43210", fromHandle: (value) => `https://wa.me/${value.replace(/\D/g, "")}` },
  telegram: { id: "telegram", name: "Telegram", hosts: ["t.me", "telegram.me"], placeholder: "@yourname", fromHandle: (value) => `https://t.me/${handle(value)}` },
  linkedin: { id: "linkedin", name: "LinkedIn", hosts: ["linkedin.com"], placeholder: "linkedin.com/in/yourname", fromHandle: (value) => `https://www.linkedin.com/in/${handle(value)}` },
  pinterest: { id: "pinterest", name: "Pinterest", hosts: ["pinterest.com", "pin.it"], placeholder: "@yourname", fromHandle: (value) => `https://www.pinterest.com/${handle(value)}` },
  website: { id: "website", name: "Website", hosts: [], placeholder: "https://yoursite.com" },
};

export const socialPlatformList: SocialPlatform[] = socialPlatformIds.map((id) => socialPlatforms[id]);

export interface SocialLink {
  platform: SocialPlatformId;
  url: string;
  /** A name the owner gave it, shown instead of the platform name. Required for "website". */
  label?: string | null;
}

export const maxSocialLinks = 10;

function hostMatches(host: string, allowed: string[]): boolean {
  const bare = host.toLowerCase().replace(/^www\./, "");
  return allowed.some((entry) => bare === entry || bare.endsWith(`.${entry}`));
}

/**
 * Turns what the owner typed (a handle, a number or a link) into the stored https link, or explains what is wrong.
 * A link must be https and on the platform's own site; "website" takes any https link.
 */
export function normaliseSocialUrl(platformId: SocialPlatformId, input: string): { ok: true; url: string } | { ok: false; message: string } {
  const platform = socialPlatforms[platformId];
  const typed = input.trim();
  if (!typed) return { ok: false, message: `Enter your ${platform.name} link.` };
  const looksLikeLink = /^[a-z][a-z0-9+.-]*:/i.test(typed) || /^[^\s/@]+\.[^\s/]+\//.test(typed) || (platform.hosts.length > 0 && hostMatches(typed.split("/")[0] ?? "", platform.hosts));
  let candidate: string;
  if (looksLikeLink) {
    candidate = /^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`;
  } else if (platform.fromHandle) {
    if (platformId === "whatsapp" ? !/^\+?[\d\s()-]{6,20}$/.test(typed) : !/^@?[\w.-]{1,100}$/.test(typed)) {
      return { ok: false, message: platformId === "whatsapp" ? "Enter the number with its country code." : `Enter your ${platform.name} username or link.` };
    }
    candidate = platform.fromHandle(typed);
  } else {
    candidate = `https://${typed}`;
  }
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, message: "That link does not look right." };
  }
  if (url.protocol !== "https:") return { ok: false, message: "Use a link that starts with https://." };
  if (url.username || url.password) return { ok: false, message: "That link does not look right." };
  if (!url.hostname.includes(".")) return { ok: false, message: "That link does not look right." };
  if (platform.hosts.length > 0 && !hostMatches(url.hostname, platform.hosts)) {
    return { ok: false, message: `Use a ${platform.name} link (${platform.hosts[0]}).` };
  }
  const href = url.toString();
  if (href.length > 300) return { ok: false, message: "That link is too long." };
  return { ok: true, url: href };
}

/** One stored link, checked again on save so nothing but a clean https link reaches a public page. */
export const socialLinkSchema = z
  .object({
    platform: z.enum(socialPlatformIds),
    url: z.string().trim().min(1).max(300),
    label: z.string().trim().max(40).nullable().optional(),
  })
  .strict()
  .transform((value, context) => {
    const checked = normaliseSocialUrl(value.platform, value.url);
    if (!checked.ok) {
      context.addIssue({ code: "custom", path: ["url"], message: checked.message });
      return z.NEVER;
    }
    if (value.platform === "website" && !value.label) {
      context.addIssue({ code: "custom", path: ["label"], message: "Give this link a name." });
      return z.NEVER;
    }
    // Only "Website" links carry a name of their own; any other platform is always shown by its own name.
    const label = value.platform === "website" ? value.label : undefined;
    const link: SocialLink = { platform: value.platform, url: checked.url, ...(label ? { label } : {}) };
    return link;
  });

export const socialLinksSchema = z.array(socialLinkSchema).max(maxSocialLinks, `Add at most ${maxSocialLinks} links.`);

/** Reads stored links, dropping anything that no longer passes the checks. */
export function parseSocialLinks(value: unknown): SocialLink[] {
  if (!Array.isArray(value)) return [];
  const links: SocialLink[] = [];
  for (const entry of value.slice(0, maxSocialLinks)) {
    const parsed = socialLinkSchema.safeParse(entry);
    if (parsed.success) links.push(parsed.data);
  }
  return links;
}

/** The name to show for a link. */
export function socialLinkName(link: SocialLink): string {
  return link.label || socialPlatforms[link.platform].name;
}
