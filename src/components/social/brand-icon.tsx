import { Globe, Link as LinkIcon } from "lucide-react";
import { useId } from "react";
import {
  siFacebook,
  siInstagram,
  siPinterest,
  siSnapchat,
  siTelegram,
  siThreads,
  siTiktok,
  siWhatsapp,
  siX,
  siYoutube,
  type SimpleIcon,
} from "simple-icons";

import type { SocialPlatformId } from "@/lib/social-links";

import { brandLogos } from "./brand-logos";
import { cn } from "@/lib/utils";

/** Simple Icons (CC0). LinkedIn is not in the set, so it and plain websites use lucide outlines. */
const brandIcons: Partial<Record<SocialPlatformId, SimpleIcon>> = {
  instagram: siInstagram,
  facebook: siFacebook,
  x: siX,
  threads: siThreads,
  tiktok: siTiktok,
  youtube: siYoutube,
  snapchat: siSnapchat,
  whatsapp: siWhatsapp,
  telegram: siTelegram,
  pinterest: siPinterest,
};

/** The platform's logo in the current text colour, so it suits light, dark and muted places alike. */
export function BrandIcon({ platform, className }: { platform: SocialPlatformId; className?: string }) {
  const icon = brandIcons[platform];
  if (!icon) {
    const Outline = platform === "website" ? Globe : LinkIcon;
    return <Outline aria-hidden="true" className={cn("size-4 shrink-0", className)} />;
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={cn("size-4 shrink-0", className)}>
      <path d={icon.path} />
    </svg>
  );
}

/**
 * The platform's official full-colour logo, drawn as it is (no tile behind it): WhatsApp's green bubble, YouTube's
 * red play button, Facebook's blue circle. Black marks (X, Threads) follow the text colour so they stay visible in
 * dark mode. Two marks are not in the logo set in colour, so they are drawn here: Instagram's gradient app icon and
 * Snapchat's ghost on its yellow square. Plain websites and other links use a lucide outline.
 */
export function BrandLogo({ platform, className }: { platform: SocialPlatformId; className?: string }) {
  // Gradient ids must be unique per drawing: a logo that appears twice (or once in a closed menu) would otherwise
  // point at a gradient the browser does not paint.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const logo = brandLogos[platform];
  if (logo) {
    const body = logo.body.replace(/id="([^"]+)"/g, `id="$1-${uid}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-${uid})`);
    return (
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${logo.width} ${logo.height}`}
        fill="currentColor"
        className={cn("size-5 shrink-0 text-foreground", className)}
        // Static markup generated at build time from the CC0 logo set (scripts/generate-brand-logos.mjs).
        dangerouslySetInnerHTML={{ __html: body }}
      />
    );
  }
  if (platform === "instagram") {
    const gradient = `instagram-${uid}`;
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className={cn("size-5 shrink-0", className)}>
        <defs>
          <radialGradient id={gradient} cx="0.3" cy="1.07" r="1.5">
            <stop offset="0" stopColor="#fdf497" />
            <stop offset="0.05" stopColor="#fdf497" />
            <stop offset="0.45" stopColor="#fd5949" />
            <stop offset="0.6" stopColor="#d6249f" />
            <stop offset="0.9" stopColor="#285aeb" />
          </radialGradient>
        </defs>
        <rect width="24" height="24" rx="6" fill={`url(#${gradient})`} />
        <g transform="translate(4.8 4.8) scale(0.6)">
          <path d={siInstagram.path} fill="#ffffff" />
        </g>
      </svg>
    );
  }
  if (platform === "snapchat") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className={cn("size-5 shrink-0", className)}>
        <rect width="24" height="24" rx="5.5" fill={`#${siSnapchat.hex}`} />
        <g transform="translate(4.2 4.2) scale(0.65)">
          <path d={siSnapchat.path} fill="#ffffff" stroke="#000000" strokeWidth="1.2" strokeLinejoin="round" />
        </g>
      </svg>
    );
  }
  return <BrandIcon platform={platform} className={cn("size-5 text-muted-foreground", className)} />;
}
