"use client";

import { useMemo, useState } from "react";

import { matchesSearch, serviceCategories } from "@/lib/business-page";
import type { Location, Practitioner, Service } from "@/lib/domain";

import { useTerms } from "../terms/business-profile-context";
import { ALL, FilterBar, FilterChips, FilterSelect, NoMatches, ResultCount } from "./directory-filters";
import { ServiceLinkCard } from "./service-link-card";

/**
 * Every listed service, with a search box and filters for group, person and branch. Each card opens the booking
 * with that service chosen.
 */
export function ServicesDirectory({ slug, services, practitioners, locations, initialCategory }: {
  slug: string;
  services: Service[];
  practitioners: Practitioner[];
  locations: Location[];
  /** The group chosen on the business page, if any. */
  initialCategory?: string;
}) {
  const t = useTerms();
  const listed = useMemo(() => services.filter((service) => service.isActive !== false && service.visibility !== "hidden"), [services]);
  const categories = useMemo(() => serviceCategories(listed), [listed]);
  const people = useMemo(
    () => practitioners.filter((person) => person.isActive && listed.some((service) => service.practitionerIds.includes(person.id))),
    [practitioners, listed],
  );
  const branches = useMemo(
    () => locations.filter((location) => location.isActive !== false && listed.some((service) => service.locationIds.includes(location.id))),
    [locations, listed],
  );

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(initialCategory && categories.includes(initialCategory) ? initialCategory : ALL);
  const [person, setPerson] = useState(ALL);
  const [branch, setBranch] = useState(ALL);

  const names = useMemo(() => new Map(people.map((item) => [item.id, item.name])), [people]);
  const shown = listed.filter(
    (service) =>
      (category === ALL || service.category === category) &&
      (person === ALL || service.practitionerIds.includes(person)) &&
      (branch === ALL || service.locationIds.includes(branch)) &&
      matchesSearch(query, service.name, service.description, service.category, ...service.practitionerIds.map((id) => names.get(id))),
  );
  const filtered = query.trim() !== "" || category !== ALL || person !== ALL || branch !== ALL;
  const clear = () => {
    setQuery("");
    setCategory(ALL);
    setPerson(ALL);
    setBranch(ALL);
  };
  const pictureLayout = listed.some((service) => service.imageUrl);

  return (
    <div className="flex flex-col gap-4">
      <FilterBar query={query} onQuery={setQuery} placeholder={`Search ${t.services}`}>
        {[
          people.length > 1 && (
            <FilterSelect key="person" label={`Filter by ${t.provider}`} anyLabel={`Any ${t.provider}`} options={people.map((item) => ({ value: item.id, label: item.name }))} value={person} onChange={setPerson} />
          ),
          branches.length > 1 && (
            <FilterSelect key="branch" label={`Filter by ${t.location}`} anyLabel={`Any ${t.location}`} options={branches.map((item) => ({ value: item.id, label: item.name }))} value={branch} onChange={setBranch} />
          ),
        ]}
      </FilterBar>
      <FilterChips label={`Filter ${t.services} by group`} groups={categories} value={category} onChange={setCategory} />
      <ResultCount shown={shown.length} total={listed.length} one={t.service} many={t.services} filtered={filtered} onClear={clear} />

      {shown.length > 0 ? (
        <ul className={pictureLayout ? "grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-3" : "grid w-full gap-2 md:grid-cols-2"}>
          {shown.map((service) => (
            <li key={service.id} className="w-full min-w-0">
              <ServiceLinkCard service={service} slug={slug} picture={pictureLayout} />
            </li>
          ))}
        </ul>
      ) : (
        <NoMatches many={t.services} onClear={clear} />
      )}
    </div>
  );
}
