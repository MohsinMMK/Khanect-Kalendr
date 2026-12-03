"use client";

import { CircleAlert } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toastManager } from "@/components/ui/toast";
import { conferencingAppSchema, conferencingLabels, type ConferencingApp } from "@/lib/conferencing";

import { useConferencing, useSaveConferencing } from "./conferencing-queries";

const unset = "unset";

/** One self-saving "which video app" dropdown, shared by the person's default and a service's own choice. */
export function ConferencingSelect({ id, serviceId, label, unsetLabel, hint, blockUnavailable }: {
  id: string;
  serviceId?: string;
  label: string;
  /** What choosing nothing means. */
  unsetLabel: string;
  hint: string;
  /** A person can only pick what works for them now; a service may be set ahead of its team connecting calendars. */
  blockUnavailable: boolean;
}) {
  const query = useConferencing(serviceId);
  const save = useSaveConferencing(serviceId);
  if (query.isPending) return <Skeleton role="status" aria-label={`Loading ${label}`} className="h-16 w-full" />;
  if (query.isError) {
    return (
      <Alert variant="error">
        <CircleAlert aria-hidden="true" />
        <AlertDescription className="flex flex-wrap items-center gap-3">
          {query.error.message}
          <Button size="sm" variant="outline" className="min-h-11 sm:min-h-8" onClick={() => void query.refetch()}>Try again</Button>
        </AlertDescription>
      </Alert>
    );
  }
  const { app, options } = query.data;
  const items = [{ value: unset, label: unsetLabel }, ...options.map((option) => ({ value: option.app, label: conferencingLabels[option.app] }))];
  const chosen = options.find((option) => option.app === app);
  // Reasons for what cannot be used, so a greyed-out choice is never a mystery.
  const reasons = options.filter((option) => !option.available && option.reason && (blockUnavailable || option.app === app));

  function choose(next: string | null) {
    const parsed = conferencingAppSchema.safeParse(next);
    const value: ConferencingApp | null = parsed.success ? parsed.data : null;
    if (value === app) return;
    save.mutate({ app: value, previous: app }, {
      onSuccess: () => toastManager.add({ title: "Saved", description: "New bookings use it. Bookings already made keep their link.", type: "success" }),
      onError: (error) => toastManager.add({ title: "That could not be saved", description: error.message, type: "error" }),
    });
  }

  return (
    <div className="flex w-full flex-col gap-1.5">
      <Label id={id} className="text-sm font-medium">{label}</Label>
      <Select value={app ?? unset} items={items} onValueChange={choose} disabled={save.isPending}>
        <SelectTrigger size="lg" aria-labelledby={id}><SelectValue /></SelectTrigger>
        <SelectPopup>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}
              disabled={blockUnavailable && item.value !== app && options.find((option) => option.app === item.value)?.available === false}>
              {item.label}
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
      <p className="text-xs text-muted-foreground">{hint}</p>
      {chosen && !chosen.available ? <p role="status" className="text-xs text-warning-foreground">Until then, bookings use another video link.</p> : null}
      {reasons.length > 0 ? (
        <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
          {reasons.map((option) => <li key={option.app}><span className="font-medium">{conferencingLabels[option.app]}:</span> {option.reason}</li>)}
        </ul>
      ) : null}
    </div>
  );
}
