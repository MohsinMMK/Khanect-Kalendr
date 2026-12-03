"use client";

import Image from "next/image";
import Link from "next/link";
import {
  AccessibilityIcon,
  CalendarCheck2,
  ChevronRightIcon,
  ListChecksIcon,
  MapPinIcon,
  PhoneIcon,
  Share2Icon,
} from "lucide-react";
import { useMemo, useState } from "react";

import { SocialLinkIcons } from "@/components/social/social-link-icons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardPanel } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  addressLine,
  shortAddressLine,
  bookingHref,
  mapHref,
  orderedLocations,
  serviceCategories,
  sortByPopularity,
  SHOWN_ON_PHONE,
  SHOWN_ON_WIDE,
  type WeekHours,
} from "@/lib/business-page";
import type { Clinic, Location, Practitioner, Service } from "@/lib/domain";
import type { PublicReview, RatingSummaries } from "@/lib/reviews";
import { cn } from "@/lib/utils";

import { getInitials } from "../booking/booking-shell";
import { phoneHref } from "../booking/booking-format";
import { useTerms } from "../terms/business-profile-context";
import { HoursButton } from "./hours-drawer";
import { RatingLine, ReviewItem } from "./ratings";
import { shareLink } from "./share-link";
import { ServiceLinkCard } from "./service-link-card";
import { TeamProfileCard } from "./team-profile-card";

const ALL = "all";
const REVIEWS_SHOWN = 3;

export interface BusinessPageProps {
  clinic: Clinic;
  locations: Location[];
  services: Service[];
  practitioners: Practitioner[];
  ratings?: RatingSummaries;
  hours: Record<string, WeekHours>;
  freeDays: Record<string, string[]>;
  reviews: PublicReview[];
  /** The business's "Help me choose" questions, when it has switched them on. */
  guide?: { title: string; intro: string } | null;
  /** The business's "YYYY-MM-DD" today, worked out on the server so both renders agree. */
  todayKey: string;
  /** Monday-first index of today at the business. */
  todayIndex: number;
}

/** The page's centred column. The header and the section links run full width; their content and everything below sit on it. */
const column = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8";

export function BusinessPage({ clinic, locations, services, practitioners, ratings, hours, freeDays, reviews, guide, todayKey, todayIndex }: BusinessPageProps) {
  const t = useTerms();
  const [category, setCategory] = useState<string>(ALL);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const categories = useMemo(() => serviceCategories(services), [services]);

  const shownServices = services.filter((service) => category === ALL || service.category === category);
  // The full list keeps the group chosen here.
  const servicesHref = `/b/${clinic.slug}/services${category === ALL ? "" : `?category=${encodeURIComponent(category)}`}`;
  const people = useMemo(() => sortByPopularity(practitioners, ratings?.byPractitioner), [practitioners, ratings]);
  const pictureLayout = services.some((service) => service.imageUrl);
  // Active branches, one with opening hours first, so the header's address and hours are a place people can visit.
  const branches = useMemo(() => orderedLocations(locations, hours), [locations, hours]);
  // A new business may not have an address yet: show no empty pin or empty "Location" box.
  const firstLocation = branches.find((location) => location.address || location.city);
  const aboutLocations = branches.filter((location) => location.address || location.city || location.accessibleEntrance);
  const visibleReviews = showAllReviews ? reviews : reviews.slice(0, REVIEWS_SHOWN);

  return (
    <div className="flex flex-col">
      {/* The header runs edge to edge of the window, the way a profile page opens. Its content lines up with the
          column below. */}
      <header data-slot="business-header" className="border-b bg-card motion-safe:fade-in-0 motion-safe:animate-in motion-safe:duration-700">
        {/* The cover leads the page like a profile header. Without a photo a quiet band keeps the same shape. */}
        <div
          className={cn(
            "relative w-full overflow-hidden bg-linear-135 from-muted via-muted to-primary/15",
            clinic.coverUrl ? "aspect-[3/1] max-h-80 sm:aspect-[4/1] lg:aspect-[5/1]" : "h-24 sm:h-36",
          )}
        >
          {clinic.coverUrl ? (
            <Image
              src={clinic.coverUrl}
              alt=""
              fill
              unoptimized
              priority
              sizes="100vw"
              className="object-cover motion-safe:zoom-in-105 motion-safe:animate-in motion-safe:duration-1400 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]"
            />
          ) : null}
        </div>
        <div className={cn(column, "grid gap-x-4 gap-y-4 pb-6 [grid-template-areas:'logo'_'info'_'actions'] sm:grid-cols-[1fr_auto] sm:pb-8 sm:[grid-template-areas:'logo_actions'_'info_info']")}>
          {/* The logo rests on the cover's bottom edge, the way a profile picture does; the business's links sit
              in the space beside it, in each platform's own colour. */}
          <div className="flex min-w-0 items-end gap-3 [grid-area:logo]">
            <Avatar
              className="relative z-10 -mt-10 size-20 shrink-0 rounded-2xl bg-card text-xl shadow-md ring-4 ring-card sm:-mt-12 sm:size-24 sm:text-2xl"
              aria-hidden="true"
            >
              {clinic.logoUrl ? <AvatarImage src={clinic.logoUrl} alt="" className="object-cover" /> : null}
              <AvatarFallback className="rounded-2xl">{getInitials(clinic.name)}</AvatarFallback>
            </Avatar>
            <SocialLinkIcons links={clinic.socialLinks} max={4} owner={clinic.name} brand className="min-w-0 flex-nowrap gap-1 pb-1" />
          </div>
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2 [grid-area:actions] sm:flex sm:items-center sm:self-end sm:pt-3">
            <Button size="lg" className={clinic.phone ? "sm:order-last" : "col-span-2 sm:order-last"} render={<Link href={bookingHref(clinic.slug)} />}>
              <CalendarCheck2 aria-hidden="true" />
              Book now
            </Button>
            {clinic.phone ? (
              <Button size="lg" variant="outline" render={<a href={phoneHref(clinic.phone)} />}>
                <PhoneIcon aria-hidden="true" />
                Call
              </Button>
            ) : null}
            <Button
              size="icon-lg"
              variant="outline"
              aria-label={`Share ${clinic.name}`}
              className="sm:order-first"
              onClick={() => void shareLink({ title: clinic.name, path: `/b/${clinic.slug}` })}
            >
              <Share2Icon aria-hidden="true" />
            </Button>
          </div>
          <div className="flex min-w-0 flex-col gap-2 [grid-area:info]">
            <div className="flex flex-col gap-1">
              <h1 className="font-heading font-semibold text-2xl leading-tight sm:text-3xl">{clinic.name}</h1>
            </div>
            <RatingLine summary={ratings?.business} />
            <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5">
              {firstLocation ? (
                <a
                  href={mapHref(firstLocation, clinic.name)}
                  target="_blank"
                  rel="noreferrer"
                  title={addressLine(firstLocation)}
                  className="inline-flex min-w-0 max-w-full items-center gap-1.5 text-muted-foreground text-sm underline-offset-4 hover:text-foreground hover:underline sm:max-w-[min(36rem,60%)]"
                >
                  <MapPinIcon aria-hidden="true" className="size-4 shrink-0" />
                  {/* One line whatever was typed: a short form that cuts off with an ellipsis; the full address is
                      read out and shown on hover. */}
                  <span aria-hidden="true" className="min-w-0 truncate">{shortAddressLine(firstLocation)}</span>
                  {branches.length > 1 ? <span aria-hidden="true" className="shrink-0">+{branches.length - 1}</span> : null}
                  <span className="sr-only">
                    {addressLine(firstLocation)}
                    {branches.length > 1 ? `, and ${branches.length - 1} more ${branches.length === 2 ? t.location : t.locations}` : ""} (opens a map in a new tab)
                  </span>
                </a>
              ) : null}
              <HoursButton clinic={clinic} locations={branches} hours={hours} todayIndex={todayIndex} />
            </div>
          </div>
        </div>
      </header>


      <div
        className={cn(
          column,
          "flex flex-col gap-8 pt-8 sm:pt-10",
          // The page settles in calmly, one block after another. Plain CSS, so it plays before the page is interactive
          // and stays still for people who ask for less motion.
          "*:motion-safe:fade-in-0 *:motion-safe:slide-in-from-bottom-2 *:motion-safe:animate-in *:motion-safe:fill-mode-both *:motion-safe:duration-700 *:motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]",
          "[&>*:nth-child(2)]:delay-90 [&>*:nth-child(3)]:delay-180 [&>*:nth-child(4)]:delay-270 [&>*:nth-child(5)]:delay-360 [&>*:nth-child(n+6)]:delay-450",
        )}
      >
        {guide ? (
          <Card>
            <CardPanel className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <ListChecksIcon aria-hidden="true" className="size-5" />
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className="break-words font-medium">{guide.title}</h2>
                  <p className="break-words text-muted-foreground text-sm">
                    {guide.intro || `Answer a few questions and we'll show the ${t.providers} and ${t.services} that fit.`}
                  </p>
                </div>
              </div>
              <Button variant="outline" className="shrink-0" render={<Link href={`/b/${clinic.slug}/find`} />}>
                Answer a few questions
              </Button>
            </CardPanel>
          </Card>
        ) : null}

        {people.length > 0 ? (
          <section aria-labelledby="team-heading" className="flex flex-col gap-3">
            <SectionHeading id="team-heading" title={t.Providers} href={`/b/${clinic.slug}/team`} linkLabel={`View all ${t.providers}`} />
            <ul className={cn("mx-auto grid w-full max-w-[624px] grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-4 sm:gap-y-6 lg:max-w-[932px] lg:grid-cols-3", collapsed)}>
              {people.map((person) => (
                <li key={person.id} className="flex justify-center">
                  <TeamProfileCard
                    person={person}
                    slug={clinic.slug}
                    locale={clinic.locale}
                    services={services}
                    rating={ratings?.byPractitioner[person.id]}
                    days={freeDays[person.id] ?? []}
                    todayKey={todayKey}
                    words={{ one: t.Service, many: t.Services }}
                  />
                </li>
              ))}
            </ul>
            <SeeAll count={people.length} href={`/b/${clinic.slug}/team`} noun={t.providers} />
          </section>
        ) : null}

        {services.length > 0 ? (
          <section id="services" aria-labelledby="services-heading" className="flex w-full min-w-0 flex-col gap-3">
            <SectionHeading id="services-heading" title={t.Services} href={servicesHref} linkLabel={`View all ${t.services}`} />
            {categories.length > 0 ? (
              <div className="-mx-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <ToggleGroup
                  aria-label={`Filter ${t.services}`}
                  value={[category]}
                  onValueChange={(value) => setCategory(value[0] ?? ALL)}
                  variant="outline"
                  className="w-max flex-nowrap gap-2 *:rounded-full! *:border-s! *:before:rounded-full!"
                >
                  {[ALL, ...categories].map((item) => (
                    <ToggleGroupItem key={item} value={item} size="sm" className="shrink-0">
                      {item === ALL ? "All" : item}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            ) : null}
            {shownServices.length > 0 ? (
              <ul className={cn(pictureLayout ? "grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-3" : "grid w-full gap-2 md:grid-cols-2", collapsed)}>
                {shownServices.map((service) => (
                  <li key={service.id} className="w-full min-w-0">
                    <ServiceLinkCard service={service} slug={clinic.slug} picture={pictureLayout} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground text-sm">No {t.services} in this group.</p>
            )}
            <SeeAll count={shownServices.length} href={servicesHref} noun={t.services} />
          </section>
        ) : null}

        {reviews.length > 0 ? (
          <section id="reviews" aria-labelledby="reviews-heading" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="reviews-heading" className="font-heading font-semibold text-lg">Reviews</h2>
              <RatingLine summary={ratings?.business} />
            </div>
            <Card>
              <CardPanel className="divide-y">
                {visibleReviews.map((review) => (
                  <ReviewItem key={review.id} review={review} locale={clinic.locale} services={services} practitioners={practitioners} />
                ))}
              </CardPanel>
            </Card>
            {reviews.length > REVIEWS_SHOWN ? (
              <Button variant="outline" className="self-start" onClick={() => setShowAllReviews((value) => !value)} aria-expanded={showAllReviews}>
                {showAllReviews ? "Show fewer reviews" : "See all reviews"}
              </Button>
            ) : null}
          </section>
        ) : null}

        {clinic.about || aboutLocations.length > 0 ? (
          <section id="about" aria-labelledby="about-heading" className="flex flex-col gap-3">
          <h2 id="about-heading" className="font-heading font-semibold text-lg">About</h2>
          <Card>
            <CardPanel className="flex flex-col gap-5">
              {clinic.about ? <p className="whitespace-pre-line text-sm">{clinic.about}</p> : null}
              {aboutLocations.map((location, index) => (
                <div key={location.id} className="flex flex-col gap-3">
                  {index > 0 || clinic.about ? <Separator /> : null}
                  <div className="flex flex-col gap-1">
                    <h3 className="font-medium text-sm">{aboutLocations.length > 1 ? location.name : t.Location}</h3>
                    {location.address || location.city ? (
                    <a
                      href={mapHref(location, clinic.name)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-start gap-1.5 text-muted-foreground text-sm underline-offset-4 hover:text-foreground hover:underline"
                    >
                      <MapPinIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                      <span>
                        {addressLine(location)}
                        <span className="sr-only"> (opens a map in a new tab)</span>
                      </span>
                    </a>
                    ) : null}
                    {location.accessibleEntrance ? (
                      <p className="inline-flex items-center gap-1.5 text-muted-foreground text-sm">
                        <AccessibilityIcon aria-hidden="true" className="size-4 shrink-0" />
                        Step-free entrance
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
            </CardPanel>
          </Card>
          </section>
        ) : null}
      </div>
    </div>
  );
}

/** Only the first few cards show here: four on a phone, six on wider screens. The rest are on their own page. */
// Written out in full so Tailwind finds the classes; keep the numbers in step with SHOWN_ON_PHONE and SHOWN_ON_WIDE.
const collapsed = "max-sm:[&>li:nth-child(n+5)]:hidden sm:[&>li:nth-child(n+7)]:hidden";

/** "Show all 10 doctors" under a list that is longer than fits; on wider screens only when it has more than six. */
/** Opens the full list on its own page. Shown only when this page holds some of it back. */
function SeeAll({ count, href, noun }: { count: number; href: string; noun: string }) {
  if (count <= SHOWN_ON_PHONE) return null;
  return (
    <Button variant="outline" className={cn("self-center", count <= SHOWN_ON_WIDE && "sm:hidden")} render={<Link href={href} />}>
      See all {count} {noun}
      <ChevronRightIcon aria-hidden="true" />
    </Button>
  );
}

/** A section title with a link to the section's own page on the right. */
function SectionHeading({ id, title, href, linkLabel }: { id: string; title: string; href: string; linkLabel: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 id={id} className="font-heading font-semibold text-lg">{title}</h2>
      <Link href={href} aria-label={linkLabel} className="inline-flex shrink-0 items-center gap-0.5 font-medium text-sm underline-offset-4 hover:underline">
        View all
        <ChevronRightIcon aria-hidden="true" className="size-4" />
      </Link>
    </div>
  );
}
