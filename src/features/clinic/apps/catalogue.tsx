"use client";

import { BarChart3, Calendar, Code2, CreditCard, Globe, MessageSquare, SearchX, Users, Video, Workflow, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { appCategories, appCategoryLabels, type AppCard, type AppCategory } from "@/lib/apps/catalog";

import { AppLogo } from "./app-logo";
import { appActionLabel, AppStateBadge } from "./app-state";

const categoryIcons: Record<AppCategory, LucideIcon> = {
  calendar: Calendar, video: Video, payments: CreditCard, messaging: MessageSquare, analytics: BarChart3, crm: Users, automation: Workflow, website: Globe, developer: Code2,
};

export function matchesApp(app: AppCard, text: string): boolean {
  const needle = text.trim().toLowerCase();
  return needle === "" || `${app.name} ${app.tagline} ${appCategoryLabels[app.category]}`.toLowerCase().includes(needle);
}

export function NothingMatches({ onClear }: { onClear: () => void }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon"><SearchX aria-hidden="true" /></EmptyMedia>
        <EmptyTitle>Nothing matches</EmptyTitle>
        <EmptyDescription>Try another word, or show all apps.</EmptyDescription>
      </EmptyHeader>
      <Button type="button" variant="outline" onClick={onClear}>Clear the search</Button>
    </Empty>
  );
}

function AppTile({ app, canInstall, onOpen }: { app: AppCard; canInstall: boolean; onOpen: (key: string) => void }) {
  const action = appActionLabel(app, canInstall);
  return (
    <Card render={<li />} className="min-w-0">
      <CardHeader className="p-4">
        {/* The state sits beside the logo, so the name and description keep the card's whole width. */}
        <div className="mb-2 flex items-start justify-between gap-2">
          <AppLogo appKey={app.key} />
          <AppStateBadge state={app.state} />
        </div>
        <CardTitle render={<h3 />} className="text-base">{app.name}</CardTitle>
        <CardDescription>{app.tagline}</CardDescription>
      </CardHeader>
      <CardFooter className="mt-auto flex-col items-stretch gap-2 px-4 pb-4">
        {app.needsUpgrade && app.state !== "active" ? <p className="text-muted-foreground text-xs">Comes with the Growth plan.</p> : null}
        <Button type="button" size="lg" variant={action === "Install" || action === "Connect" ? "default" : "outline"} aria-label={`${action} ${app.name}`} onClick={() => onOpen(app.key)}>
          {action}
        </Button>
      </CardFooter>
    </Card>
  );
}

/** The App store: categories with how many apps each holds, then the apps themselves. */
export function Catalogue({ apps, search, onClearSearch, category, onCategory, canInstall, onOpen }: {
  apps: AppCard[];
  search: string;
  onClearSearch: () => void;
  category: AppCategory | null;
  onCategory: (category: AppCategory | null) => void;
  canInstall: boolean;
  onOpen: (key: string) => void;
}) {
  const counts = appCategories.map((id) => ({ id, count: apps.filter((app) => app.category === id).length })).filter((item) => item.count > 0);
  const shown = apps.filter((app) => (category === null || app.category === category) && matchesApp(app, search));
  const heading = category ? appCategoryLabels[category] : "All apps";
  return (
    <div className="flex flex-col gap-5">
      <ToggleGroup
        aria-label="Categories"
        className="grid w-full grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-9"
        value={category ? [category] : []}
        onValueChange={(next: string[]) => onCategory(appCategories.find((id) => id === next[0]) ?? null)}
        variant="outline"
      >
        {counts.map(({ id, count }) => {
          const Icon = categoryIcons[id];
          return (
            <ToggleGroupItem key={id} value={id} className="!h-auto min-h-20 w-full min-w-0 flex-col items-start justify-between gap-2 !rounded-xl !border p-2 text-start whitespace-normal sm:p-2.5">
              <Icon aria-hidden="true" />
              <span className="flex w-full min-w-0 flex-col">
                <span className="truncate font-medium text-sm">{appCategoryLabels[id]}</span>
                <span className="text-muted-foreground text-xs tabular-nums">{count} {count === 1 ? "app" : "apps"}</span>
              </span>
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
      <section aria-labelledby="apps-heading" className="flex flex-col gap-3">
        <div className="flex min-h-8 items-center justify-between gap-2">
          <h2 id="apps-heading" className="font-semibold text-base">{heading}</h2>
          {category ? <Button type="button" variant="ghost" size="sm" onClick={() => onCategory(null)}>Show all apps</Button> : null}
        </div>
        {shown.length === 0 ? <NothingMatches onClear={() => { onClearSearch(); onCategory(null); }} /> : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {shown.map((app) => <AppTile key={app.key} app={app} canInstall={canInstall} onOpen={onOpen} />)}
          </ul>
        )}
      </section>
    </div>
  );
}
