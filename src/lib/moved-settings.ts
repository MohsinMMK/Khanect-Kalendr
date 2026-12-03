/** Settings sections that became pages of their own, so an old link (`/settings?section=apps`) still arrives. */
const movedSections: Record<string, string> = {
  apps: "/apps",
  reviews: "/reviews",
  spam: "/spam",
  activity: "/activity",
};

export function movedSettingsAddress(section: unknown): string | null {
  return typeof section === "string" && Object.hasOwn(movedSections, section) ? movedSections[section]! : null;
}
