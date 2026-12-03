import ProfileCard from "@/components/profile-card/profile-card";
import { ProfileCardTags } from "@/components/profile-card/profile-card-tags";
import { personCardStats } from "@/components/profile-card/person-stats";
import { bookingHref, dayChipParts } from "@/lib/business-page";
import type { Practitioner, Service } from "@/lib/domain";

import { DayStrip } from "./person-card";

/**
 * One team member as a profile card, the same on the business page and the team page: portrait, what they do,
 * their figures and links, their next free days as shortcuts into the booking, and a Book button.
 */
export function TeamProfileCard({
  person,
  slug,
  locale,
  services,
  rating,
  days,
  todayKey,
  nextLabel,
  words,
}: {
  person: Practitioner;
  slug: string;
  locale: string;
  /** Every listed service; the card picks the ones this person offers. */
  services: Service[];
  rating: { average: number | null; count: number } | undefined;
  /** Their next free days (date keys), soonest first. */
  days: string[];
  todayKey: string;
  /** Their next free time, e.g. "Mon 30 Nov, 10:00 am", when the page knows it. Otherwise the first free day is shown. */
  nextLabel?: string;
  /** The business's word for a service, e.g. "Appointment type". */
  words: { one: string; many: string };
}) {
  const offered = services.filter((service) => service.visibility !== "hidden" && service.practitionerIds.includes(person.id));
  const first = days[0];
  const free = nextLabel ?? (first ? dayChipParts(first, todayKey, locale).full : undefined);
  return (
    <ProfileCard
      name={person.name}
      title={[person.title, person.specialty].filter(Boolean).join(" · ")}
      avatarUrl={person.photoUrl}
      href={`/b/${slug}/team/${person.id}`}
      handle={free ?? "No free days this week"}
      status={free ? (nextLabel ? "Next free time" : "Next free day") : "Check back soon"}
      statusColor={free ? "#22c55e" : "#a1a1aa"}
      contactText="Book"
      contactLabel={`Book with ${person.name}`}
      contactIcon="calendar"
      contactHref={bookingHref(slug, { person: person.id })}
      details={offered.length > 0 ? <ProfileCardTags heading={`${person.name} offers`} tags={offered.map((service) => service.name)} /> : undefined}
      detailsLabel={`What ${person.name} offers`}
      bio={person.bio}
      stats={personCardStats(person, rating, { count: offered.length, ...words })}
      links={person.socialLinks}
      calendar={
        days.length > 0 ? (
          <>
            <p className="profile-card__calendar-label">Free days</p>
            <DayStrip
              days={days.map((key) => ({ key, href: bookingHref(slug, { person: person.id, date: key }) }))}
              todayKey={todayKey}
              locale={locale}
              label={`Next free days with ${person.name}`}
              chipClassName="profile-card__day"
            />
          </>
        ) : undefined
      }
    />
  );
}
