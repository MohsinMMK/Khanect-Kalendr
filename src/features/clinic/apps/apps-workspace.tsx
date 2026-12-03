"use client";

import { Info, RefreshCw } from "lucide-react";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { useState } from "react";

import { ExpandingSearch } from "@/components/expanding-search";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { WorkspaceFrame, WorkspacePage } from "@/components/workspace-page";
import { useTerms } from "@/features/terms/business-profile-context";
import { appCategories, type AppCard } from "@/lib/apps/catalog";

import { useCatalogLookups } from "../clinic-catalog";
import { errorText } from "../developers/shared";
import { useStaffAccess } from "../staff-access";
import { useApps } from "./api";
import { AppDrawer } from "./app-drawer";
import { Catalogue } from "./catalogue";
import { ClientsPanel, GrantsPanel } from "./connections";
import { InstalledApps } from "./installed";

const tabs = ["store", "installed", "signed-in", "yours"] as const;

/** The Apps page: find, connect, set up and remove every app and connection in one place. */
export function AppsWorkspace() {
  const database = useCatalogLookups().database;
  const access = useStaffAccess();
  const t = useTerms();
  const canInstall = access.can("apps.manage");
  const canRegister = access.can("api.manage");
  // The tab, category and open app live in the address, so a link, a reload or Back shows the same thing.
  const [askedTab, setTab] = useQueryState("tab", parseAsStringLiteral(tabs).withDefault("store"));
  const [category, setCategory] = useQueryState("category", parseAsStringLiteral(appCategories));
  const [openKey, setOpenKey] = useQueryState("app", parseAsString);
  const [search, setSearch] = useState("");
  const tab = askedTab === "yours" && !canRegister ? "store" : askedTab;
  const query = useApps();
  // Shown in the categories' order, so calendars lead; apps within a category keep the server's order.
  const apps: AppCard[] = [...(query.data?.apps ?? [])].sort((a, b) => appCategories.indexOf(a.category) - appCategories.indexOf(b.category));
  const searchable = tab === "store" || tab === "installed";

  const previewNote = <Alert role="note"><AlertDescription>Sign-ins and your own apps are saved on the {t.business} database, so they aren&apos;t available in the preview.</AlertDescription></Alert>;
  const withApps = (content: React.ReactNode) => {
    if (query.isPending) {
      return <div role="status" aria-label="Loading apps" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-40 w-full rounded-2xl" />)}</div>;
    }
    if (query.isError) {
      return (
        <Alert variant="error">
          <AlertTitle>Apps could not be loaded</AlertTitle>
          <AlertDescription><p>{errorText(query.error, "Check your connection and try again.")}</p>
            <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => void query.refetch()}><RefreshCw aria-hidden="true" /> Retry</Button></AlertDescription>
        </Alert>
      );
    }
    return content;
  };

  return (
    <WorkspacePage nav="apps">
      <Tabs value={tab} onValueChange={(next) => { setSearch(""); void setTab(tabs.find((id) => id === next) ?? "store"); }} className="flex-1">
        <WorkspaceFrame
          start={(
            <TabsList variant="underline" aria-label="Apps">
              <TabsTab value="store">App store</TabsTab>
              <TabsTab value="installed">Installed</TabsTab>
              <TabsTab value="signed-in">Signed in</TabsTab>
              {canRegister ? <TabsTab value="yours">Your own apps</TabsTab> : null}
            </TabsList>
          )}
          end={searchable ? <ExpandingSearch label="Search apps" placeholder="Search apps" value={search} onValueChange={setSearch} openClassName="w-48 sm:w-64" /> : undefined}
        >
          {searchable && (!database || !canInstall) ? (
            <Alert variant="info" role="note" className="mb-4">
              <Info aria-hidden="true" />
              <AlertDescription>
                {!database ? `This is the preview: you can look at every app. Connecting needs the ${t.business} database.`
                  : `You can look at every app${access.can("calendars.own") ? " and connect your own calendar" : ""}. Installing and removing apps needs permission from the owner.`}
              </AlertDescription>
            </Alert>
          ) : null}
          <TabsPanel value="store">
            {withApps(<Catalogue apps={apps} search={search} onClearSearch={() => setSearch("")} category={category} onCategory={(next) => void setCategory(next)} canInstall={canInstall} onOpen={(key) => void setOpenKey(key)} />)}
          </TabsPanel>
          <TabsPanel value="installed">
            {withApps(<InstalledApps apps={apps} search={search} onClearSearch={() => setSearch("")} canInstall={canInstall} onOpen={(key) => void setOpenKey(key)} onBrowse={() => void setTab("store")} />)}
          </TabsPanel>
          <TabsPanel value="signed-in">{database ? <GrantsPanel /> : previewNote}</TabsPanel>
          {canRegister ? <TabsPanel value="yours">{database ? <ClientsPanel isOwner={access.role === "owner"} /> : previewNote}</TabsPanel> : null}
        </WorkspaceFrame>
      </Tabs>
      <AppDrawer app={apps.find((app) => app.key === openKey) ?? null} canInstall={canInstall} database={database} onClose={() => void setOpenKey(null)} />
    </WorkspacePage>
  );
}
