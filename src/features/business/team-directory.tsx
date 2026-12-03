"use client";

import { useMemo, useState } from "react";

import { matchesSearch } from "@/lib/business-page";
import type { Location, Practitioner, Service } from "@/lib/domain";

import { useTerms } from "../terms/business-profile-context";
import { ALL, FilterBar, FilterChips, FilterSelect, NoMatches, ResultCount } from "./directory-filters";
import { TeamProfileCard } from "./team-profile-card";

/** One person on the team page, with what the server already worked out for their card. */
export interface TeamEntry {
  person: Practitioner;
  days: string[];
  nextLabel?: string;
  rating?: { average: number | null; count: number };
}

/**
 * Everyone who takes bookings as profile cards, searchable and filtered by speciality, service and branch.
 * Two cards to a row on phones and tablets, three on desktop.
 */
export function TeamDirectory({ slug, locale, todayKey, entries, services, locations }: {
  slug: string;
  locale: string;
  todayKey: string;
  entries: TeamEntry[];
  /** Every service in the catalog; only listed ones are used. */
  services: Service[];
  locations: Location[];
}) {
  const t = useTerms();
  const listed = useMemo(() => services.filter((service) => service.isActive !== false && service.visibility !== "hidden"), [services]);
  const specialties = useMemo(
    () => [...new Set(entries.map(({ person }) => person.specialty.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [entries],
  );
  const offered = useMemo(
    () => listed.filter((service) => entries.some(({ person }) => service.practitionerIds.includes(person.id))),
    [listed, entries],
  );
  const branches = useMemo(
    () => locations.filter((location) => location.isActive !== false && entries.some(({ person }) => person.locationIds.includes(location.id))),
    [locations, entries],
  );

  const [query, setQuery] = useState("");
  const [specialty, setSpecialty] = useState(ALL);
  const [service, setService] = useState(ALL);
  const [branch, setBranch] = useState(ALL);

  const shown = entries.filter(({ person }) => {
    const theirs = listed.filter((item) => item.practitionerIds.includes(person.id));
    return (
      (specialty === ALL || person.specialty.trim() === specialty) &&
      (service === ALL || theirs.some((item) => item.id === service)) &&
      (branch === ALL || person.locationIds.includes(branch)) &&
      matchesSearch(query, person.name, person.title, person.specialty, person.languages ?? undefined, person.qualifications ?? undefined, ...theirs.map((item) => item.name))
    );
  });
  const filtered = query.trim() !== "" || specialty !== ALL || service !== ALL || branch !== ALL;
  const clear = () => {
    setQuery("");
    setSpecialty(ALL);
    setService(ALL);
    setBranch(ALL);
  };

  return (
    <div className="flex flex-col gap-4">
      <FilterBar query={query} onQuery={setQuery} placeholder={`Search ${t.providers}`}>
        {[
          offered.length > 1 && (
            <FilterSelect key="service" label={`Filter by ${t.service}`} anyLabel={`Any ${t.service}`} options={offered.map((item) => ({ value: item.id, label: item.name }))} value={service} onChange={setService} />
          ),
          branches.length > 1 && (
            <FilterSelect key="branch" label={`Filter by ${t.location}`} anyLabel={`Any ${t.location}`} options={branches.map((item) => ({ value: item.id, label: item.name }))} value={branch} onChange={setBranch} />
          ),
        ]}
      </FilterBar>
      {specialties.length > 1 ? <FilterChips label={`Filter ${t.providers} by speciality`} groups={specialties} value={specialty} onChange={setSpecialty} /> : null}
      <ResultCount shown={shown.length} total={entries.length} one={t.provider} many={t.providers} filtered={filtered} onClear={clear} />

      {shown.length > 0 ? (
        <ul className="mx-auto grid w-full max-w-[624px] grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-4 sm:gap-y-6 lg:max-w-[932px] lg:grid-cols-3">
          {shown.map(({ person, days, nextLabel, rating }) => (
            <li key={person.id} className="flex justify-center">
              <TeamProfileCard
                person={person}
                slug={slug}
                locale={locale}
                services={services}
                rating={rating}
                days={days}
                todayKey={todayKey}
                nextLabel={nextLabel}
                words={{ one: t.Service, many: t.Services }}
              />
            </li>
          ))}
        </ul>
      ) : (
        <NoMatches many={t.providers} onClear={clear} />
      )}
    </div>
  );
}
