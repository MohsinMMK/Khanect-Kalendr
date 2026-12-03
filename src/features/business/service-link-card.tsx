import Image from "next/image";
import Link from "next/link";
import { CalendarCheck2, ChevronRightIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { bookingHref } from "@/lib/business-page";
import type { Service } from "@/lib/domain";

import { serviceMeta } from "../booking/service-card";

/** One service as a link into its booking: a list row, or a picture card when the business has service photos. */
export function ServiceLinkCard({ service, slug, picture }: { service: Service; slug: string; picture: boolean }) {
  const isRequest = service.bookingMode === "request";
  const href = bookingHref(slug, { service: service.id });
  if (!picture) {
    return (
      <Link
        href={href}
        className="group flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl border bg-card p-3.5 transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium">{service.name}</span>
            {isRequest ? <Badge variant="outline">Request</Badge> : null}
          </span>
          <span className="text-muted-foreground text-sm tabular-nums">{serviceMeta(service)}</span>
          {service.description ? <span className="line-clamp-1 text-muted-foreground text-sm md:text-xs">{service.description}</span> : null}
        </span>
        <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </Link>
    );
  }
  return (
    <Link
      href={href}
      className="group flex h-full w-full min-w-0 items-stretch gap-3 overflow-hidden rounded-xl border bg-card p-2.5 transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-col sm:gap-0 sm:p-0"
    >
      <span className="relative size-22 shrink-0 overflow-hidden rounded-lg bg-accent sm:aspect-[4/3] sm:size-auto sm:w-full sm:rounded-none">
        {service.imageUrl ? (
          <Image src={service.imageUrl} alt="" fill unoptimized sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 88px" className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.03]" />
        ) : (
          <span className="flex size-full items-center justify-center text-muted-foreground">
            <CalendarCheck2 className="size-6 sm:size-8" aria-hidden="true" />
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 sm:justify-start sm:p-4">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium">{service.name}</span>
          {isRequest ? <Badge variant="outline">Request</Badge> : null}
        </span>
        <span className="text-muted-foreground text-sm tabular-nums">{serviceMeta(service)}</span>
        {service.description ? <span className="line-clamp-1 text-muted-foreground text-sm sm:line-clamp-2 sm:text-xs">{service.description}</span> : null}
      </span>
    </Link>
  );
}
