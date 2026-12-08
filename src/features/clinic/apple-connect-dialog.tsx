"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CheckboxGroup } from "@/components/ui/checkbox-group";
import { Dialog, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toastManager } from "@/components/ui/toast";
import { useTerms } from "@/features/terms/business-profile-context";
import { APPLE_ACCOUNT_URL, CALENDAR_POLL_MINUTES, appleLoginInputSchema, type AppleCalendars, type AppleLoginInput } from "@/lib/calendar-sync";

import { touchTarget } from "./calendar-confirm";
import { useCheckApple, useConnectApple } from "./queries/calendars";

type FieldErrors = { appleId?: string; appPassword?: string };
type Found = AppleCalendars & { login: AppleLoginInput };

const nowhere = "none";

/** Step 2: where bookings are written and which calendars block time. Only reached once iCloud accepted the password. */
function ChooseCalendars({ found, onBack, onDone }: { found: Found; onBack: () => void; onDone: () => void }) {
  const t = useTerms();
  const connect = useConnectApple();
  const [writeTo, setWriteTo] = useState(found.suggested.writeTo ?? nowhere);
  const [checkFor, setCheckFor] = useState<string[]>(found.suggested.checkFor);
  const writeItems = [{ value: nowhere, label: "Nowhere" }, ...found.calendars.filter((calendar) => calendar.canWrite).map((calendar) => ({ value: calendar.id, label: calendar.name }))];

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    connect.mutate({ ...found.login, writeTo: writeTo === nowhere ? null : writeTo, checkFor }, {
      onSuccess: () => {
        toastManager.add({ title: "Apple Calendar connected", description: "Your calendars are being read now.", type: "success" });
        onDone();
      },
    });
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-col" aria-label="Choose Apple calendars">
      <DialogHeader>
        <DialogTitle>Choose your calendars</DialogTitle>
        <DialogDescription>Apple accepted the password. Pick how Khanect Kalendr uses your calendars. You can change this later.</DialogDescription>
      </DialogHeader>
      <DialogPanel className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <Label id="apple-write-to" className="text-sm font-medium">Write new bookings to</Label>
          <Select value={writeTo} onValueChange={(next) => setWriteTo(next ?? nowhere)} items={writeItems}>
            <SelectTrigger size="lg" aria-labelledby="apple-write-to"><SelectValue /></SelectTrigger>
            <SelectPopup>{writeItems.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectPopup>
          </Select>
          {found.suggested.writesElsewhere ? (
            <p className="text-xs text-muted-foreground">Your {t.appointments} are already written to another calendar. Choosing one here moves them to Apple.</p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <p id="apple-check-for" className="text-sm font-medium">Check for conflicts</p>
          <p className="text-xs text-muted-foreground">Times you are busy in a ticked calendar are not offered for new {t.appointments}.</p>
          <CheckboxGroup aria-labelledby="apple-check-for" value={checkFor} onValueChange={setCheckFor} className="gap-0">
            {found.calendars.map((calendar) => (
              <Label key={calendar.id} className="flex min-h-11 w-full cursor-pointer items-center gap-3 font-normal sm:min-h-8">
                <Checkbox value={calendar.id} />
                <span className="min-w-0 truncate">{calendar.name}</span>
              </Label>
            ))}
          </CheckboxGroup>
        </div>
        <p className="text-xs text-muted-foreground">
          New and changed {t.appointments} are written within moments. iCloud cannot tell Khanect Kalendr about your own events, so Khanect Kalendr looks every {CALENDAR_POLL_MINUTES} minutes.
        </p>
        {connect.isError ? <p role="alert" className="text-sm text-destructive-foreground">{connect.error.message}</p> : null}
      </DialogPanel>
      <DialogFooter>
        <Button type="button" variant="outline" className={touchTarget} onClick={onBack}>Back</Button>
        <Button type="submit" className={touchTarget} loading={connect.isPending}>Connect</Button>
      </DialogFooter>
    </form>
  );
}

/** Step 1: how to make the password, then try it. */
function SignIn({ onFound, initialAppleId }: { onFound: (found: Found) => void; initialAppleId: string }) {
  const check = useCheckApple();
  const [errors, setErrors] = useState<FieldErrors>({});

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = appleLoginInputSchema.safeParse({ appleId: data.get("appleId"), appPassword: data.get("appPassword") });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] === "appleId" ? "appleId" : "appPassword";
        next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    check.mutate(parsed.data, {
      onSuccess: (result) => onFound({ ...result, login: parsed.data }),
      onError: (error) => setErrors({ appPassword: error.message }),
    });
  }

  return (
    <Form errors={errors} onSubmit={submit} className="flex min-h-0 flex-col" aria-label="Connect Apple Calendar">
      <DialogHeader>
        <DialogTitle>Connect Apple Calendar</DialogTitle>
        <DialogDescription>Use an app-specific password. Never type your normal Apple password here.</DialogDescription>
      </DialogHeader>
      <DialogPanel className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 rounded-xl border p-3">
          <ol className="list-decimal space-y-1 ps-4 text-sm">
            <li>Check that two-factor authentication is on for your Apple Account. Apple only offers these passwords when it is.</li>
            <li>At account.apple.com, open <span className="font-medium">Sign-In and Security</span>, then <span className="font-medium">App-Specific Passwords</span>.</li>
            <li>Make one called Khanect Kalendr and paste it below.</li>
          </ol>
          <Button variant="outline" className={`${touchTarget} self-start`} render={<a href={APPLE_ACCOUNT_URL} target="_blank" rel="noopener noreferrer" />}>
            Open account.apple.com<ExternalLink aria-hidden="true" />
          </Button>
        </div>
        <Field name="appleId">
          <FieldLabel>Apple ID email</FieldLabel>
          <Input name="appleId" type="email" autoComplete="off" inputMode="email" size="lg" placeholder="you@icloud.com" defaultValue={initialAppleId} />
          <FieldError />
        </Field>
        <Field name="appPassword">
          <FieldLabel>App-specific password</FieldLabel>
          <Input name="appPassword" type="password" autoComplete="off" size="lg" placeholder="abcd-efgh-ijkl-mnop" />
          <FieldDescription>It lets Khanect Kalendr read and write your calendar. You can switch it off at Apple at any time.</FieldDescription>
          <FieldError />
        </Field>
      </DialogPanel>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" className={touchTarget} />}>Cancel</DialogClose>
        <Button type="submit" className={touchTarget} loading={check.isPending}>Find my calendars</Button>
      </DialogFooter>
    </Form>
  );
}

/**
 * Apple has no sign-in screen to send people to, so they paste an app-specific password here. iCloud is asked for the
 * calendars before anything is saved, then the person picks which ones to write to and check.
 */
export function AppleConnectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [found, setFound] = useState<Found | null>(null);
  const [appleId, setAppleId] = useState("");

  function change(next: boolean) {
    if (!next) {
      // The password is forgotten with the dialog.
      setFound(null);
      setAppleId("");
    }
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogPopup className="sm:max-w-md">
        {found
          ? <ChooseCalendars found={found} onBack={() => setFound(null)} onDone={() => change(false)} />
          : <SignIn initialAppleId={appleId} onFound={(next) => { setAppleId(next.login.appleId); setFound(next); }} />}
      </DialogPopup>
    </Dialog>
  );
}
