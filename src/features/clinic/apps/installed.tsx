"use client";

import { Blocks } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardPanel, CardTitle } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { appCategories, appCategoryLabels, isAppInstalled, type AppCard } from "@/lib/apps/catalog";

import { AppLogo } from "./app-logo";
import { appActionLabel, AppStateBadge } from "./app-state";
import { matchesApp, NothingMatches } from "./catalogue";

/** What the business has now, one card per category. */
export function InstalledApps({ apps, search, onClearSearch, canInstall, onOpen, onBrowse }: {
  apps: AppCard[];
  search: string;
  onClearSearch: () => void;
  canInstall: boolean;
  onOpen: (key: string) => void;
  onBrowse: () => void;
}) {
  const installed = apps.filter((app) => isAppInstalled(app.state));
  if (installed.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon"><Blocks aria-hidden="true" /></EmptyMedia>
          <EmptyTitle>Nothing installed yet</EmptyTitle>
          <EmptyDescription>Apps you connect show here, grouped by what they do.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent><Button type="button" onClick={onBrowse}>Browse the App store</Button></EmptyContent>
      </Empty>
    );
  }
  const shown = installed.filter((app) => matchesApp(app, search));
  if (shown.length === 0) return <NothingMatches onClear={onClearSearch} />;
  return (
    <div className="flex flex-col gap-4">
      {appCategories.map((category) => {
        const group = shown.filter((app) => app.category === category);
        if (group.length === 0) return null;
        return (
          <Card key={category} render={<section aria-labelledby={`installed-${category}`} />}>
            <CardHeader className="px-4 py-3">
              <CardTitle render={<h2 id={`installed-${category}`} />} className="text-base">{appCategoryLabels[category]}</CardTitle>
            </CardHeader>
            <CardPanel className="px-4 pt-0 pb-1">
              <ul className="flex flex-col divide-y">
                {group.map((app) => {
                  const action = appActionLabel(app, canInstall);
                  return (
                    <li key={app.key} className="flex items-center gap-3 py-3">
                      <AppLogo appKey={app.key} />
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                          <h3 className="font-medium text-sm">{app.name}</h3>
                          <AppStateBadge state={app.state} />
                        </div>
                        {app.statusText ? <p className="text-muted-foreground text-xs">{app.statusText}</p> : null}
                      </div>
                      <Button type="button" variant="outline" size="lg" aria-label={`${action} ${app.name}`} onClick={() => onOpen(app.key)}>{action}</Button>
                    </li>
                  );
                })}
              </ul>
            </CardPanel>
          </Card>
        );
      })}
    </div>
  );
}
