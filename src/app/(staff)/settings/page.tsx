import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SettingsWorkspace } from "@/features/clinic/settings-workspace";
import { movedSettingsAddress } from "@/lib/moved-settings";
import { currentStaffWords } from "@/server/business-profile";
import { requirePageAccess } from "@/server/staff-page-guard";
import { currentStaffNavLabels } from "@/server/sidebar-labels";

export async function generateMetadata(): Promise<Metadata> {
  const [t, labels] = await Promise.all([currentStaffWords(), currentStaffNavLabels()]);
  return {
    // Renaming Settings renames its tab too; otherwise it keeps the business word ("Salon settings").
    title: labels.settings === "Settings" ? `${t.Business} settings` : labels.settings,
    description: `${t.Customer} booking page, hours, team, and later reminder and website setup.`,
  };
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // A section that is now a page of its own: old links go there, and that page checks who may open it.
  const moved = movedSettingsAddress((await searchParams).section);
  if (moved) redirect(moved);
  await requirePageAccess("settings");
  // A full page with its own sidebar (the staff frame swaps it in under /settings); the section is in the address.
  return <SettingsWorkspace />;
}
