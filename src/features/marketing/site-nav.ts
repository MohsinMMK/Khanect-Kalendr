/**
 * The marketing pages, in nav order. Every public page Khanect Kalendr markets lives here. `label` and `summary` are what
 * the site shows; `title` and `description` are what a search result or link preview shows.
 */
export const marketingPages = [
  {
    href: "/online-booking",
    label: "Online booking",
    summary: "A booking page, website embed and forms your customers use without an account.",
    title: "Online booking page and website widget",
    description: "A booking page, website embed and forms that customers use on their own, without an account.",
  },
  {
    href: "/front-desk",
    label: "Front desk",
    summary: "Today, the schedule, walk-ins, check-in and the waitlist for the people running the day.",
    title: "Front desk schedule, walk-ins and waitlist",
    description: "Today, the schedule, walk-ins, the waitlist, customer profiles and team logins for the people who run the day.",
  },
  {
    href: "/industries",
    label: "Businesses",
    summary: "Salons, tutors, studios and clinics, each in their own words.",
    title: "Booking software for salons, tutors and studios",
    description: "One booking product for salons, tutors, studios, clinics and more, set up in your own words for customers, staff and the bookings themselves.",
  },
  {
    href: "/clinics",
    label: "Clinics",
    summary: "Records, a patient portal, family bookings and recalls for healthcare and dental.",
    title: "Clinic and dental appointment booking",
    description: "For general practice and dental clinics: visit documents with their own permissions, a patient portal, family bookings, recalls, rooms and chairs.",
  },
  {
    href: "/trust",
    label: "Privacy and security",
    summary: "Roles, branch limits, second factor, an activity log and a privacy centre.",
    title: "Privacy and security",
    description: "How Khanect Kalendr keeps each business's data apart, gives people only the pages they need, and records who changed what.",
  },
] as const;

/** The home page, as search results and link previews show it. */
export const homePage = {
  href: "/",
  title: "Khanect Kalendr · Online booking and scheduling for any business",
  description:
    "Online booking and scheduling for salons, tutors, studios and clinics: a booking page, a front desk for the day, and your own words for customers and staff.",
} as const;

export type MarketingPath = typeof homePage.href | (typeof marketingPages)[number]["href"];

/** One marketing page's search title (with the product's name) and description. */
export function searchFacts(path: MarketingPath): { title: string; description: string } {
  const page = marketingPages.find((candidate) => candidate.href === path);
  if (!page) return { title: homePage.title, description: homePage.description };
  return { title: `${page.title} · Khanect Kalendr`, description: page.description };
}
