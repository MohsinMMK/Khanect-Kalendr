import type { Metadata } from "next";

import { BookingShell } from "@/features/booking/booking-shell";
import { DirectoryHeader } from "@/features/business/directory-header";
import { TeamDirectory } from "@/features/business/team-directory";
import { dateKeyIn, pageColumn } from "@/lib/business-page";
import { canonicalUrl } from "@/lib/seo";
import { profileWords } from "@/lib/terminology";
import { loadDiscoveryState } from "@/server/discovery";
import { publicAppUrl } from "@/server/env";
import { pageMetadata } from "@/server/page-seo";
import { loadNextFreeDays, loadNextOpenings } from "@/server/business-page";

import { getBusinessCatalog } from "../catalog";
import { unavailablePage } from "@/features/booking/unavailable-page";

interface TeamPageProps {
  params: Promise<{ clinicSlug: string }>;
}

export async function generateMetadata({ params }: TeamPageProps): Promise<Metadata> {
  const { clinicSlug } = await params;
  const catalog = await getBusinessCatalog(clinicSlug);
  if (!catalog) return { title: "Page unavailable", robots: { index: false, follow: false } };
  const state = await loadDiscoveryState(clinicSlug);
  const t = profileWords(catalog.profile);
  // Indexed only when the business page itself is: discovery off keeps this list out of search engines too.
  return pageMetadata({
    title: `Our ${t.providers} · ${catalog.clinic.name}`,
    description: `Everyone at ${catalog.clinic.name}, what they offer and when they are next free.`,
    canonical: canonicalUrl({ appUrl: publicAppUrl(), customHost: state?.customHost, path: `/b/${catalog.clinic.slug}/team` }),
    indexable: state?.indexable ?? false,
    siteName: catalog.clinic.name,
  });
}

/** "Tue 3 Dec, 10:30 am" in the business's own time, so the page needs no script to read right. */
function openingLabel(startsAt: string, timeZone: string, locale: string): string {
  const day = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone }).format(new Date(startsAt));
  const time = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone }).format(new Date(startsAt));
  return `${day}, ${time}`;
}

/** Everyone who takes bookings, each with what they offer and their next free time. */
export default async function TeamPage({ params }: TeamPageProps) {
  const { clinicSlug } = await params;
  const catalog = await getBusinessCatalog(clinicSlug);
  if (!catalog) return unavailablePage(clinicSlug);
  const t = profileWords(catalog.profile);
  const now = new Date();
  const [openings, freeDays] = await Promise.all([
    loadNextOpenings(catalog).catch(() => ({}) as Record<string, string>),
    loadNextFreeDays(catalog, now).catch(() => ({}) as Record<string, string[]>),
  ]);
  const timeZone = catalog.locations[0]?.timezone ?? catalog.clinic.timezone;
  const todayKey = dateKeyIn(now, timeZone);
  const people = catalog.practitioners.filter((person) => person.isActive && catalog.services.some((service) => service.practitionerIds.includes(person.id)));

  return (
    <BookingShell topBar={false} fullWidth clinicName={catalog.clinic.name} clinicPhone={catalog.clinic.phone} logoUrl={catalog.clinic.logoUrl} brand={catalog.clinic.brand} profile={catalog.profile}>
      <DirectoryHeader clinic={catalog.clinic} title={`Our ${t.providers}`} description="Pick someone to see what they offer and book with them." />
      <div className={`${pageColumn} flex flex-col gap-6 pt-6 sm:pt-8`}>
        {people.length === 0 ? (
          <p className="rounded-xl bg-muted/48 px-4 py-8 text-center text-muted-foreground text-sm">No one is taking online bookings right now. Please check back soon.</p>
        ) : (
          <TeamDirectory
            slug={catalog.clinic.slug}
            locale={catalog.clinic.locale}
            todayKey={todayKey}
            services={catalog.services}
            locations={catalog.locations}
            entries={people.map((person) => {
              const next = openings[person.id];
              return {
                person,
                days: freeDays[person.id] ?? [],
                nextLabel: next ? openingLabel(next, timeZone, catalog.clinic.locale) : undefined,
                rating: catalog.ratings?.byPractitioner[person.id],
              };
            })}
          />
        )}
      </div>
    </BookingShell>
  );
}
