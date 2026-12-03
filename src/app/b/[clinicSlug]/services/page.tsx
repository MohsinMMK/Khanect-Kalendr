import type { Metadata } from "next";

import { BookingShell } from "@/features/booking/booking-shell";
import { unavailablePage } from "@/features/booking/unavailable-page";
import { DirectoryHeader } from "@/features/business/directory-header";
import { ServicesDirectory } from "@/features/business/services-directory";
import { pageColumn } from "@/lib/business-page";
import { canonicalUrl } from "@/lib/seo";
import { profileWords } from "@/lib/terminology";
import { loadDiscoveryState } from "@/server/discovery";
import { publicAppUrl } from "@/server/env";
import { pageMetadata } from "@/server/page-seo";

import { getBusinessCatalog } from "../catalog";

interface ServicesPageProps {
  params: Promise<{ clinicSlug: string }>;
  searchParams: Promise<{ category?: string | string[] }>;
}

export async function generateMetadata({ params }: ServicesPageProps): Promise<Metadata> {
  const { clinicSlug } = await params;
  const catalog = await getBusinessCatalog(clinicSlug);
  if (!catalog) return { title: "Page unavailable", robots: { index: false, follow: false } };
  const state = await loadDiscoveryState(clinicSlug);
  const t = profileWords(catalog.profile);
  // Indexed only when the business page itself is: discovery off keeps this list out of search engines too.
  return pageMetadata({
    title: `All ${t.services} · ${catalog.clinic.name}`,
    description: `Every ${t.service} at ${catalog.clinic.name}, with who offers it and where. Pick one to book.`,
    canonical: canonicalUrl({ appUrl: publicAppUrl(), customHost: state?.customHost, path: `/b/${catalog.clinic.slug}/services` }),
    indexable: state?.indexable ?? false,
    siteName: catalog.clinic.name,
  });
}

/** Every listed service on one page, searchable and filtered by group, person and branch. */
export default async function ServicesPage({ params, searchParams }: ServicesPageProps) {
  const [{ clinicSlug }, query] = await Promise.all([params, searchParams]);
  const catalog = await getBusinessCatalog(clinicSlug);
  if (!catalog) return unavailablePage(clinicSlug);
  const t = profileWords(catalog.profile);
  const category = typeof query.category === "string" ? query.category : undefined;

  return (
    <BookingShell topBar={false} fullWidth clinicName={catalog.clinic.name} clinicPhone={catalog.clinic.phone} logoUrl={catalog.clinic.logoUrl} brand={catalog.clinic.brand} profile={catalog.profile}>
      <DirectoryHeader clinic={catalog.clinic} title={`All ${t.services}`} description="Search or filter, then pick one to book." />
      <div className={`${pageColumn} flex flex-col gap-6 pt-6 sm:pt-8`}>
        <ServicesDirectory
          slug={catalog.clinic.slug}
          services={catalog.services}
          practitioners={catalog.practitioners}
          locations={catalog.locations}
          initialCategory={category}
        />
      </div>
    </BookingShell>
  );
}
