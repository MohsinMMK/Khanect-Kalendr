"use client";

import { CircleAlert, Info } from "lucide-react";
import { useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { calendarProviderLabels, type CalendarProviderName } from "@/lib/calendar-sync";

import { AppleConnectDialog } from "./apple-connect-dialog";
import { touchTarget } from "./calendar-confirm";
import { ConnectAction, ConnectionCard } from "./my-calendars-connection";
import { useCalendarOverview } from "./queries/calendars";

/**
 * Everything about one calendar provider for the signed-in person: their connected accounts with the calendar choices,
 * and the button that connects another. Self-contained, so any screen (the Apps page) can place it.
 */
export function CalendarConnect({ provider, preview = false }: { provider: CalendarProviderName; preview?: boolean }) {
  const query = useCalendarOverview(!preview);
  const [apple, setApple] = useState(false);
  const label = calendarProviderLabels[provider];

  if (preview || query.data?.mode === "unavailable") {
    return (
      <Alert variant="info">
        <Info aria-hidden="true" />
        <AlertDescription>Calendar sync is not available in the preview.</AlertDescription>
      </Alert>
    );
  }
  if (query.isPending) return <Skeleton role="status" aria-label={`Loading ${label}`} className="h-16 w-full" />;
  if (query.isError || !query.data) {
    return (
      <Alert variant="error">
        <CircleAlert aria-hidden="true" />
        <AlertDescription className="flex flex-wrap items-center gap-3">
          Your calendars could not be loaded.
          <Button size="sm" variant="outline" className={touchTarget} onClick={() => void query.refetch()}>Try again</Button>
        </AlertDescription>
      </Alert>
    );
  }
  const overview = query.data;
  const availability = overview.providers.find((item) => item.provider === provider);
  const mine = overview.connections.filter((connection) => connection.mine);
  const connected = mine.filter((connection) => connection.provider === provider);
  const atLimit = mine.length >= overview.maxConnections;
  return (
    <div className="flex flex-col gap-3">
      {connected.length > 0 ? (
        <ul aria-label={`Connected ${label} accounts`} className="flex flex-col gap-3">
          {connected.map((connection) => <ConnectionCard key={connection.id} connection={connection} onReconnectApple={() => setApple(true)} />)}
        </ul>
      ) : null}
      {!availability?.available ? <p className="text-xs text-muted-foreground">{availability?.reason ?? "Not available right now."}</p> : null}
      {atLimit ? <p className="text-xs text-muted-foreground">You can connect up to {overview.maxConnections} calendars. Disconnect one to add another.</p> : null}
      <div className="flex flex-nowrap items-center gap-2">
        <ConnectAction provider={provider} label={connected.length > 0 ? `Add another ${label} account` : `Connect ${label}`}
          variant={connected.length > 0 ? "outline" : "default"} disabled={!availability?.available || atLimit} onApple={() => setApple(true)} />
      </div>
      <AppleConnectDialog open={apple} onOpenChange={setApple} />
    </div>
  );
}
