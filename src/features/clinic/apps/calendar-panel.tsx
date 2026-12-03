"use client";

import { CircleAlert, Info } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { CalendarOverview, CalendarProviderName } from "@/lib/calendar-sync";

import { AppleConnectDialog } from "../apple-connect-dialog";
import { CalendarFeed } from "../calendar-feed";
import { ConnectAction, ConnectionCard } from "../my-calendars-connection";
import { useCalendarOverview } from "../queries/calendars";
import { useStaffAccess } from "../staff-access";

function Note({ children }: { children: React.ReactNode }) {
  return (
    <Alert variant="info" role="note">
      <Info aria-hidden="true" />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}

function ProviderConnections({ provider, overview, own }: { provider: CalendarProviderName; overview: CalendarOverview; own: boolean }) {
  const [apple, setApple] = useState(false);
  const unavailableHere = overview.mode === "unavailable";
  const connections = overview.connections.filter((connection) => connection.provider === provider);
  const availability = overview.providers.find((item) => item.provider === provider);
  const atLimit = overview.connections.filter((connection) => connection.mine).length >= overview.maxConnections;
  const reason = !own ? "Connecting your own calendar is switched off for your login."
    : unavailableHere ? "Calendar sync is not available in the preview."
      : !availability?.available ? availability?.reason ?? "Not available right now."
        : atLimit ? `You can connect up to ${overview.maxConnections} calendars. Disconnect one to add another.` : null;
  const mine = connections.some((connection) => connection.mine);
  return (
    <>
      {connections.length > 0 ? (
        <ul aria-label="Connected calendars" className="flex flex-col gap-3">
          {connections.map((connection) => <ConnectionCard key={connection.id} connection={connection} onReconnectApple={() => setApple(true)} />)}
        </ul>
      ) : null}
      <div className="flex flex-col items-start gap-2">
        <ConnectAction provider={provider} label={mine ? "Connect another account" : "Connect"} variant={mine ? "outline" : "default"} disabled={reason !== null} onApple={() => setApple(true)} />
        {reason ? <p className="text-muted-foreground text-xs">{reason}</p>
          : provider === "apple" ? null : <p className="text-muted-foreground text-xs">After you agree at {provider === "google" ? "Google" : "Microsoft"}, you come back to My profile, where the new calendar shows.</p>}
      </div>
      <AppleConnectDialog open={apple} onOpenChange={setApple} />
    </>
  );
}

/**
 * A person's own calendar connection inside an app's panel. The cards, buttons and dialogs are the ones My profile uses;
 * only which provider shows is decided here.
 */
export function CalendarPanel({ calendar }: { calendar: CalendarProviderName | "feed" }) {
  const access = useStaffAccess();
  const own = access.can("calendars.own");
  const allowed = own || access.can("calendars.manage");
  const query = useCalendarOverview(allowed);

  if (!allowed) return <Note>Connecting calendars is switched off for your login. The owner can change that on the Team page.</Note>;
  if (query.isPending) return <div role="status" aria-label="Loading your calendars" className="flex flex-col gap-3"><Skeleton className="h-16 w-full" /></div>;
  if (query.isError) {
    return (
      <Alert variant="error">
        <CircleAlert aria-hidden="true" />
        <AlertDescription className="flex flex-wrap items-center gap-3">
          Your calendars could not be loaded.
          <Button size="sm" variant="outline" onClick={() => void query.refetch()}>Try again</Button>
        </AlertDescription>
      </Alert>
    );
  }
  const overview = query.data;
  return (
    <section aria-label={calendar === "feed" ? "Your private link" : "Your connection"} className="flex flex-col gap-3">
      {calendar === "feed" ? (
        overview.mode === "unavailable" ? <Note>The calendar feed is not available in the preview.</Note>
          : own ? <CalendarFeed feed={overview.feed} /> : <Note>Making your own link is switched off for your login.</Note>
      ) : <ProviderConnections provider={calendar} overview={overview} own={own} />}
      {overview.mode === "unavailable" ? null : (
        <p className="text-sm"><Link href="/profile" className="underline underline-offset-4">All calendar settings are on My profile</Link></p>
      )}
    </section>
  );
}
