"use client";

import { Copy, Ellipsis } from "lucide-react";

import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuLinkItem, MenuPopup, MenuSeparator, MenuSub, MenuSubPopup, MenuSubTrigger, MenuTrigger } from "@/components/ui/menu";
import { toastManager } from "@/components/ui/toast";
import { socialLinkName, type SocialLink } from "@/lib/social-links";
import { cn } from "@/lib/utils";

import { BrandIcon, BrandLogo } from "./brand-icon";

async function copyLink(link: SocialLink) {
  try {
    await navigator.clipboard.writeText(link.url);
    toastManager.add({ title: "Link copied", description: "Paste it in your browser to open it there.", type: "success" });
  } catch {
    toastManager.add({ title: "The link could not be copied", description: link.url, type: "error" });
  }
}

/**
 * A row of brand icons, each a plain link that opens in a new tab. On a phone the platform's app opens it when it
 * is installed (the links are the platforms' own https links); on a computer the browser does. The last button
 * lists every link and can copy one, for someone who wants it in the browser instead of the app.
 */
export function SocialLinkIcons({ links, max = 4, className, owner, brand = false }: {
  links: SocialLink[] | undefined;
  /** Each platform's official full-colour logo, for a profile header. Otherwise quiet icons in the text colour. */
  brand?: boolean;
  /** How many icons show before the rest move into the menu. */
  max?: number;
  className?: string;
  /** Whose links these are, read out with each one, e.g. "Dr Rao on Instagram". */
  owner?: string;
}) {
  if (!links || links.length === 0) return null;
  const shown = links.slice(0, max);
  const hidden = links.length - shown.length;
  const label = (link: SocialLink) => (owner ? `${owner} on ${socialLinkName(link)}` : socialLinkName(link));

  return (
    <ul className={cn("flex flex-wrap items-center gap-1", className)} aria-label={owner ? `${owner}'s links` : "Links"}>
      {shown.map((link, index) => (
        <li key={`${index}-${link.platform}-${link.url}`} className="flex">
          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${label(link)} (opens in a new tab)`}
            title={socialLinkName(link)}
            className={cn(
              "relative grid place-items-center rounded-full outline-none transition focus-visible:ring-2 focus-visible:ring-ring",
              brand
                ? "size-8 hover:scale-110 hover:opacity-90 motion-reduce:hover:scale-100"
                : "size-8 text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            {brand ? <BrandLogo platform={link.platform} className="size-[22px]" /> : <BrandIcon platform={link.platform} />}
          </a>
        </li>
      ))}
      <li>
        <Menu>
          <MenuTrigger
            aria-label={hidden > 0 ? `${hidden} more link${hidden === 1 ? "" : "s"}, and copy a link` : "All links, and copy a link"}
            className={cn(
              "grid min-w-8 place-items-center rounded-full px-1.5 text-muted-foreground text-xs outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-accent",
              "h-8",
            )}
          >
            {hidden > 0 ? `+${hidden}` : <Ellipsis aria-hidden="true" className="size-4" />}
          </MenuTrigger>
          <MenuPopup align="start" className="max-w-72">
            <MenuGroup>
              <MenuGroupLabel>Open</MenuGroupLabel>
              {links.map((link, index) => (
                <MenuLinkItem key={`${index}-${link.platform}-${link.url}`} href={link.url} target="_blank" rel="noopener noreferrer">
                  <BrandIcon platform={link.platform} />
                  <span className="truncate">{socialLinkName(link)}</span>
                </MenuLinkItem>
              ))}
            </MenuGroup>
            <MenuSeparator />
            <MenuSub>
              <MenuSubTrigger>
                <Copy aria-hidden="true" />
                Copy a link
              </MenuSubTrigger>
              <MenuSubPopup>
                {links.map((link, index) => (
                  <MenuItem key={`${index}-${link.platform}-${link.url}`} onClick={() => void copyLink(link)}>
                    <BrandIcon platform={link.platform} />
                    <span className="truncate">{socialLinkName(link)}</span>
                  </MenuItem>
                ))}
              </MenuSubPopup>
            </MenuSub>
          </MenuPopup>
        </Menu>
      </li>
    </ul>
  );
}
