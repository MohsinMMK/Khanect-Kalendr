import type { Metadata } from "next";

import { AppsWorkspace } from "@/features/clinic/apps/apps-workspace";
import { requirePageAccess } from "@/server/staff-page-guard";
import { currentStaffNavLabels } from "@/server/sidebar-labels";

export async function generateMetadata(): Promise<Metadata> {
  const labels = await currentStaffNavLabels();
  return { title: labels.apps, description: "Calendars, video, payments, messaging and every other connection.", robots: { index: false, follow: false } };
}

export default async function Page() {
  await requirePageAccess("apps");
  return <AppsWorkspace />;
}
