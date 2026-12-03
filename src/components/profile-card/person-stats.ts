import type { Practitioner } from "@/lib/domain";

interface RatingLike { average: number | null; count: number }

/**
 * The figures on a person's profile card: their rating, how many reviews, years of experience and what they offer.
 * Missing ones come back empty and the card leaves them out, so a new person never shows a zero.
 */
export function personCardStats(
  person: Pick<Practitioner, "experienceYears">,
  rating: RatingLike | undefined,
  offered?: { count: number; one: string; many: string },
) {
  const rated = rating && rating.count > 0 ? rating : undefined;
  return [
    { label: "Rating", value: rated?.average != null ? `★ ${rated.average.toFixed(1)}` : null },
    { label: rated?.count === 1 ? "Review" : "Reviews", value: rated ? String(rated.count) : null },
    { label: "Years", value: person.experienceYears ? `${person.experienceYears}+` : null },
    { label: offered?.count === 1 ? offered.one : offered?.many ?? "", value: offered && offered.count > 0 ? String(offered.count) : null },
  ];
}
