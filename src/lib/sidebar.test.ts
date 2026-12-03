import { describe, expect, it } from "vitest";

import {
  defaultSidebarSettings,
  isSidebarCustomised,
  isSidebarOffByDefault,
  maxSidebarNameLength,
  readSidebarSettings,
  renameEntry,
  renameHeading,
  reorderSection,
  resolveSidebar,
  setEntryHidden,
  sidebarEntryIds,
  writeSidebarSettings,
} from "./sidebar";
import { profileWords, resolveBusinessProfile } from "./terminology";

const t = profileWords(resolveBusinessProfile({ businessType: "wellness" }));
const ids = (section: ReturnType<typeof resolveSidebar>["sections"][number]) => section.entries.map((entry) => entry.id);
const shown = (section: ReturnType<typeof resolveSidebar>["sections"][number]) => section.entries.filter((entry) => !entry.hidden).map((entry) => entry.id);

describe("sidebar defaults", () => {
  it("lists the front desk and business entries in their usual order, in the business's words", () => {
    const sidebar = resolveSidebar(t);
    expect(sidebar.sections.map((section) => section.label)).toEqual(["Front desk", "Salon"]);
    expect(shown(sidebar.sections[0]!)).toEqual(["dashboard", "schedule", "bookings", "patients", "follow-ups", "messages"]);
    expect(shown(sidebar.sections[1]!)).toEqual(["records", "billing", "reports", "apps", "settings"]);
    expect(sidebar.entries.help.section).toBe("account");
    expect(sidebar.labels.patients).toBe("Clients");
    expect(sidebar.labels.doctors).toBe("Stylists");
    expect(sidebar.labels.profile).toBe("My profile");
  });

  it("names every entry", () => {
    const sidebar = resolveSidebar(t);
    for (const id of sidebarEntryIds) expect(sidebar.labels[id].length).toBeGreaterThan(0);
  });
});

describe("renaming", () => {
  it("shows the business's own name for an entry and for a heading", () => {
    const settings = renameHeading(renameEntry(defaultSidebarSettings, "schedule", "Diary"), "front-desk", "Reception");
    const sidebar = resolveSidebar(t, settings);
    expect(sidebar.labels.schedule).toBe("Diary");
    expect(sidebar.entries.schedule.renamed).toBe(true);
    expect(sidebar.sections[0]!.label).toBe("Reception");
  });

  it("cleans a name and puts the default back for an empty one", () => {
    const named = renameEntry(defaultSidebarSettings, "bookings", "  Appointment   book  ");
    expect(named.names.bookings).toBe("Appointment book");
    expect(renameEntry(named, "bookings", "   ").names.bookings).toBeUndefined();
    expect(renameEntry(named, "bookings", "x".repeat(maxSidebarNameLength + 1)).names.bookings).toBeUndefined();
  });

  it("stores nothing for a name that equals the default", () => {
    const page = writeSidebarSettings(renameEntry(defaultSidebarSettings, "patients", "Clients"), t);
    expect(page).toEqual({});
  });

  it("follows the business's words when an entry keeps its default name", () => {
    const salon = resolveSidebar(t, readSidebarSettings(writeSidebarSettings(defaultSidebarSettings, t)));
    expect(salon.labels.patients).toBe("Clients");
    const clinic = profileWords(resolveBusinessProfile({ businessType: "healthcare" }));
    expect(resolveSidebar(clinic).labels.patients).toBe("Patients");
  });
});

describe("hiding", () => {
  it("hides an entry but still names it", () => {
    const sidebar = resolveSidebar(t, setEntryHidden(defaultSidebarSettings, "billing", true));
    expect(sidebar.entries.billing.hidden).toBe(true);
    expect(sidebar.labels.billing).toBe("Billing");
    expect(sidebar.entries.schedule.hidden).toBe(false);
  });

  it("never hides Settings, Help or My profile", () => {
    let settings = defaultSidebarSettings;
    for (const id of ["settings", "help", "profile"] as const) settings = setEntryHidden(settings, id, true);
    expect(settings.hidden).toEqual([]);
    const stored = readSidebarSettings({ lists: { entries: { hidden: ["settings", "help", "profile", "billing"] } } });
    expect(stored.hidden).toEqual(["billing"]);
    const sidebar = resolveSidebar(t, { ...defaultSidebarSettings, hidden: ["settings"] });
    expect(sidebar.entries.settings.hidden).toBe(false);
    expect(sidebar.entries.settings.locked).toBe(true);
  });

  it("shows an entry again", () => {
    const hidden = setEntryHidden(defaultSidebarSettings, "billing", true);
    expect(setEntryHidden(hidden, "billing", false).hidden).toEqual([]);
  });
});

describe("pages that are off the sidebar by default", () => {
  const moved = ["classes", "services", "doctors", "campaigns", "routing-forms", "offers", "reviews", "spam", "activity"] as const;

  it("are hidden until the business puts them back, and stored only then", () => {
    const sidebar = resolveSidebar(t);
    for (const id of moved) {
      expect(isSidebarOffByDefault(id)).toBe(true);
      expect(sidebar.entries[id].hidden).toBe(true);
    }
    const added = setEntryHidden(defaultSidebarSettings, "classes", false);
    expect(isSidebarCustomised(added)).toBe(true);
    const page = writeSidebarSettings(added, t);
    expect(page).toEqual({ options: { "show-classes": true } });
    expect(shown(resolveSidebar(t, readSidebarSettings(page)).sections[0]!)).toEqual(["dashboard", "schedule", "bookings", "patients", "follow-ups", "classes", "messages"]);
  });

  it("go away again without being recorded as hidden", () => {
    const back = setEntryHidden(setEntryHidden(defaultSidebarSettings, "offers", false), "offers", true);
    expect(writeSidebarSettings(back, t)).toEqual({});
  });

  it("ignores a show choice for anything that is not off by default", () => {
    const read = readSidebarSettings({ options: { "show-schedule": true, "show-ghost": true, "show-spam": "yes" } });
    expect(read.shown).toEqual([]);
  });

  it("loads a layout saved before the change: names, order and hidden entries kept, removed ids dropped", () => {
    const old = ["messages", "dashboard", "schedule", "bookings", "patients", "follow-ups", "classes", "records", "billing", "campaigns", "routing-forms", "offers", "reports", "reviews", "spam", "activity", "services", "doctors", "settings", "your-page", "help", "profile"];
    const read = readSidebarSettings({
      lists: { entries: { order: old, hidden: ["offers", "your-page", "billing"] } },
      options: { "name-schedule": "Diary", "name-your-page": "Shop front", "name-help": "Support" },
    });
    const sidebar = resolveSidebar(t, read);
    expect(shown(sidebar.sections[0]!)).toEqual(["messages", "dashboard", "schedule", "bookings", "patients", "follow-ups"]);
    // Apps is new: it takes its default place, after Reports.
    expect(shown(sidebar.sections[1]!)).toEqual(["records", "reports", "apps", "settings"]);
    expect(sidebar.labels.schedule).toBe("Diary");
    expect(sidebar.labels.help).toBe("Support");
    expect(read.order).not.toContain("your-page");
    expect(read.hidden).toEqual(["billing"]);
    expect(JSON.stringify(writeSidebarSettings(read, t))).not.toContain("your-page");
  });
});

describe("order", () => {
  it("reorders one section and leaves the other alone", () => {
    const settings = reorderSection(defaultSidebarSettings, "front-desk", ["messages", "dashboard", "schedule", "bookings", "patients", "follow-ups", "classes"]);
    const sidebar = resolveSidebar(t, settings);
    expect(ids(sidebar.sections[0]!)[0]).toBe("messages");
    expect(ids(sidebar.sections[1]!)).toEqual(ids(resolveSidebar(t).sections[1]!));
  });

  it("places entries the stored order does not know after the entry that precedes them by default", () => {
    const sidebar = resolveSidebar(t, { ...defaultSidebarSettings, order: ["patients", "schedule"] });
    expect(ids(sidebar.sections[0]!)).toEqual(["dashboard", "patients", "follow-ups", "classes", "messages", "schedule", "bookings"]);
  });

  it("ignores an id from another section when reordering", () => {
    const settings = reorderSection(defaultSidebarSettings, "front-desk", ["offers", "schedule"]);
    expect(ids(resolveSidebar(t, settings).sections[0]!).sort()).toEqual(ids(resolveSidebar(t).sections[0]!).sort());
  });
});

describe("storage", () => {
  it("round trips what differs from the defaults", () => {
    let settings = renameEntry(defaultSidebarSettings, "schedule", "Diary");
    settings = renameHeading(settings, "business", "Running the place");
    settings = setEntryHidden(settings, "billing", true);
    settings = reorderSection(settings, "front-desk", ["messages", "dashboard", "schedule", "bookings", "patients", "follow-ups", "classes"]);
    const page = writeSidebarSettings(settings, t);
    expect(page.options).toEqual({ "name-schedule": "Diary", "heading-business": "Running the place" });
    expect(page.lists?.entries?.hidden).toEqual(["billing"]);
    const read = readSidebarSettings(page);
    expect(resolveSidebar(t, read).labels.schedule).toBe("Diary");
    expect(ids(resolveSidebar(t, read).sections[0]!)[0]).toBe("messages");
    expect(read.hidden).toEqual(["billing"]);
  });

  it("stores nothing at all for the defaults, which is how reset works", () => {
    expect(writeSidebarSettings(defaultSidebarSettings, t)).toEqual({});
    const customised = setEntryHidden(defaultSidebarSettings, "billing", true);
    expect(isSidebarCustomised(customised)).toBe(true);
    expect(isSidebarCustomised(defaultSidebarSettings)).toBe(false);
    expect(isSidebarCustomised(readSidebarSettings({}))).toBe(false);
  });

  it("drops unknown ids, repeated ids and bad names from a stored page", () => {
    const read = readSidebarSettings({
      lists: { entries: { order: ["schedule", "ghost", "schedule", "patients"], hidden: ["ghost", "billing", "billing"] } },
      options: { "name-schedule": 12, "name-ghost": "Boo", "name-patients": "x".repeat(maxSidebarNameLength + 1), "heading-front-desk": " Reception ", "heading-ghost": "Nope" },
    });
    expect(read.order).toEqual(["schedule", "patients"]);
    expect(read.hidden).toEqual(["billing"]);
    expect(read.names).toEqual({});
    expect(read.headings).toEqual({ "front-desk": "Reception" });
  });

  it("survives an empty or missing page", () => {
    expect(readSidebarSettings(undefined)).toEqual(defaultSidebarSettings);
    expect(readSidebarSettings({})).toEqual(defaultSidebarSettings);
  });
});
