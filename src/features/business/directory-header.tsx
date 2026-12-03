import Link from "next/link";

import { SocialLinkIcons } from "@/components/social/social-link-icons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { pageColumn } from "@/lib/business-page";
import type { SocialLink } from "@/lib/social-links";

import { getInitials } from "../booking/booking-shell";

/**
 * The top of a page under a business (its team, its services): a full-width band like the business page's header,
 * with the business's logo and name (a link back to it) and its links, then the page title and a line on what to do here.
 */
export function DirectoryHeader({ clinic, title, description }: {
  clinic: { name: string; slug: string; logoUrl?: string | null; socialLinks?: SocialLink[] };
  title: string;
  description: string;
}) {
  const home = `/b/${clinic.slug}`;
  return (
    <header data-slot="directory-header" className="border-b bg-card">
      <div className={`${pageColumn} flex flex-col gap-5 py-5 sm:py-7`}>
        <div className="flex min-w-0 items-center justify-between gap-3">
          <Link href={home} className="group flex min-w-0 items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Avatar className="size-10 rounded-xl bg-card text-sm shadow-xs ring-1 ring-border" aria-hidden="true">
              {clinic.logoUrl ? <AvatarImage src={clinic.logoUrl} alt="" className="object-cover" /> : null}
              <AvatarFallback className="rounded-xl">{getInitials(clinic.name)}</AvatarFallback>
            </Avatar>
            <span className="truncate font-medium text-sm underline-offset-4 group-hover:underline">{clinic.name}</span>
          </Link>
          <SocialLinkIcons links={clinic.socialLinks} max={4} owner={clinic.name} brand className="shrink-0 flex-nowrap gap-1" />
        </div>
        <div className="flex flex-col gap-1">
          <h1 className="font-heading font-semibold text-2xl leading-tight sm:text-3xl">{title}</h1>
          <p className="text-muted-foreground text-sm">{description}</p>
        </div>
      </div>
    </header>
  );
}
