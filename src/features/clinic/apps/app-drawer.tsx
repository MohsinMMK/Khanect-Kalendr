"use client";

import { Ellipsis, KeyRound, PauseCircle, PlayCircle, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";

import { RichMenu, RichMenuContent, RichMenuItem, RichMenuTrigger } from "@/components/rich-menu";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertDialog, AlertDialogClose, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogPopup, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { ResponsiveDrawer, ResponsiveDrawerPopup } from "@/components/responsive-drawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DrawerDescription, DrawerFooter, DrawerHeader, DrawerPanel, DrawerTitle } from "@/components/ui/drawer";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toastManager } from "@/components/ui/toast";
import { appErrorMessages, type AppCard, type AppDetail } from "@/lib/apps/catalog";

import { errorText, formatStamp, serverFieldErrors } from "../developers/shared";
import {
  useAppDetail, useCheckApp, useInstallApp, useReplaceCredentials, useSaveAppSettings, useSetAppStatus, useUninstallApp,
} from "./api";
import { AppLogo } from "./app-logo";
import { AppStateBadge } from "./app-state";
import { CalendarPanel } from "./calendar-panel";
import { SettingFieldInput } from "./setting-fields";

interface FormValues { credentials: Record<string, string>; settings: Record<string, unknown> }

function Activity({ detail }: { detail: AppDetail }) {
  if (detail.events.length === 0) {
    return <p className="text-muted-foreground text-sm">Nothing yet. The first line appears when the app is checked or hears about a booking.</p>;
  }
  return (
    <ul aria-label="Recent activity" className="flex flex-col divide-y rounded-lg border">
      {detail.events.map((event) => (
        <li key={event.id} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
          <div className="flex min-w-0 flex-col">
            <span className="font-medium">{eventLabel(event.eventType)}</span>
            <span className="text-muted-foreground text-xs">
              {formatStamp(event.createdAt)}{event.errorCode ? ` · ${appErrorMessages[event.errorCode] ?? "It did not go through."}` : ""}
            </span>
          </div>
          <Badge variant={event.outcome === "delivered" ? "success" : event.outcome === "failed" ? "error" : "secondary"}>
            {event.outcome === "delivered" ? "Sent" : event.outcome === "failed" ? "Failed" : "Skipped"}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

const eventNames: Record<string, string> = {
  check: "Connection check", uninstall: "Removed",
  "appointment.created": "New booking", "appointment.rescheduled": "Booking moved", "appointment.cancelled": "Booking cancelled",
  "appointment.completed": "Visit finished", "customer.created": "New customer",
};
const eventLabel = (type: string): string => eventNames[type] ?? "Update";

function CredentialInputs({ detail, register, errors }: { detail: AppDetail; register: ReturnType<typeof useForm<FormValues>>["register"]; errors: Record<string, string> }) {
  return (
    <>
      {detail.credentialFields.map((field) => (
        <Field key={field.key} invalid={Boolean(errors[`credentials.${field.key}`])}>
          <FieldLabel>{field.label}</FieldLabel>
          <Input size="lg" type="password" autoComplete="off" spellCheck={false} placeholder={field.placeholder} {...register(`credentials.${field.key}`)} />
          {errors[`credentials.${field.key}`] ? <FieldError match>{errors[`credentials.${field.key}`]}</FieldError> : <FieldDescription>{field.help}</FieldDescription>}
        </Field>
      ))}
    </>
  );
}

function Header({ app, description }: { app: Pick<AppCard, "key" | "name" | "state">; description: string }) {
  return (
    <DrawerHeader>
      <div className="flex items-center gap-3 pe-8">
        <AppLogo appKey={app.key} />
        <div className="flex min-w-0 flex-wrap items-center gap-2"><DrawerTitle>{app.name}</DrawerTitle><AppStateBadge state={app.state} size="lg" /></div>
      </div>
      <DrawerDescription>{description}</DrawerDescription>
    </DrawerHeader>
  );
}

/** What the app can see and do, in plain words, before anyone connects it. */
function DataSent({ lines }: { lines: string[] }) {
  return (
    <section aria-labelledby="sends-title" className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3">
      <h3 id="sends-title" className="flex items-center gap-2 font-medium text-sm"><ShieldCheck aria-hidden="true" className="size-4" /> What it can see and do</h3>
      <ul className="flex list-disc flex-col gap-1 ps-5 text-sm">{lines.map((line) => <li key={line}>{line}</li>)}</ul>
    </section>
  );
}

/**
 * The panel for an app that does not install here: a calendar each person connects in place, or a feature with its own
 * settings screen. Also what someone who cannot install apps sees for the rest.
 */
function InfoBody({ app, onClose }: { app: AppCard; onClose: () => void }) {
  const manage = app.manage;
  const href = manage?.href ?? (manage?.section ? `/settings?section=${manage.section}` : null);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Header app={app} description={app.description} />
      <DrawerPanel className="flex flex-col gap-5">
        {app.statusText ? <p className="text-sm">{app.statusText}</p> : null}
        {app.needsUpgrade ? <Alert variant="warning"><AlertTitle>Part of the Growth plan</AlertTitle><AlertDescription>Upgrade your plan to use this.</AlertDescription></Alert> : null}
        {app.kind === "native" ? <Alert role="note"><AlertDescription>Installing and removing apps needs permission. Ask the owner.</AlertDescription></Alert> : null}
        {app.calendar ? <CalendarPanel calendar={app.calendar} /> : null}
        <DataSent lines={app.dataSent} />
      </DrawerPanel>
      <DrawerFooter className="flex-row items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="lg" onClick={onClose}>Close</Button>
        {manage && href ? <Button size="lg" render={<Link href={href} />}>{manage.label}</Button> : null}
      </DrawerFooter>
    </div>
  );
}

function DrawerBody({ appKey, database, onClose }: { appKey: string; database: boolean; onClose: () => void }) {
  const query = useAppDetail(appKey);
  const install = useInstallApp(appKey);
  const save = useSaveAppSettings(appKey);
  const replace = useReplaceCredentials(appKey);
  const status = useSetAppStatus(appKey);
  const check = useCheckApp(appKey);
  const remove = useUninstallApp(appKey);
  const [replacing, setReplacing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const { register, control, handleSubmit, reset } = useForm<FormValues>({ defaultValues: { credentials: {}, settings: {} } });
  const detail = query.data;

  // Fill the form from the saved choices when they change, not on every refetch of the activity log.
  const version = detail?.version ?? 0;
  const loadedKey = detail?.key;
  useEffect(() => {
    if (detail) reset({ credentials: {}, settings: detail.settings });
  }, [loadedKey, version]); // eslint-disable-line react-hooks/exhaustive-deps -- the form follows the saved version only

  if (query.isPending) return <DrawerPanel><div role="status" aria-label="Loading app" className="flex flex-col gap-3"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div></DrawerPanel>;
  if (query.isError || !detail) {
    return (
      <DrawerPanel>
        <Alert variant="error">
          <AlertTitle>This app could not be loaded</AlertTitle>
          <AlertDescription><p>{errorText(query.error, "Check your connection and try again.")}</p>
            <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => void query.refetch()}><RefreshCw aria-hidden="true" /> Retry</Button></AlertDescription>
        </Alert>
      </DrawerPanel>
    );
  }

  const installed = detail.version !== null;
  const busy = install.isPending || save.isPending || replace.isPending;
  const problem = (cause: unknown, fallback: string) => {
    const fields = serverFieldErrors(cause);
    setServerErrors(fields);
    if (Object.keys(fields).length === 0) toastManager.add({ title: fallback, description: errorText(cause, "Try again."), type: "error" });
  };

  const submit = handleSubmit(async (values) => {
    setServerErrors({});
    try {
      if (!installed) {
        await install.mutateAsync({ credentials: values.credentials, settings: values.settings });
        toastManager.add({ title: `${detail.name} is connected`, description: "Khanect Kalendr is checking the connection. The result shows under Activity.", type: "success" });
      } else if (replacing) {
        await replace.mutateAsync({ credentials: values.credentials, expectedVersion: detail.version ?? 1 });
        setReplacing(false);
        toastManager.add({ title: "New key saved", description: "Khanect Kalendr is checking it.", type: "success" });
      } else {
        await save.mutateAsync({ settings: values.settings, expectedVersion: detail.version ?? 1 });
        toastManager.add({ title: "Saved", type: "success" });
      }
    } catch (cause: unknown) {
      problem(cause, "Could not save");
    }
  });

  async function act(run: () => Promise<unknown>, done: string, fail: string) {
    try { await run(); toastManager.add({ title: done, type: "success" }); } catch (cause: unknown) { toastManager.add({ title: fail, description: errorText(cause, "Try again."), type: "error" }); }
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="flex min-h-0 flex-1 flex-col">
      <Header app={detail} description={detail.description} />
      <DrawerPanel className="flex flex-col gap-5">
        {detail.state === "failing" ? (
          <Alert variant="error">
            <AlertTitle>Switched off</AlertTitle>
            <AlertDescription>{detail.disabledReason === "credential_rejected" ? "The other service no longer accepts the saved key. Replace the key to turn it back on." : "It failed too many times in a row. Check the activity, then replace the key or send a check."}</AlertDescription>
          </Alert>
        ) : null}
        {detail.needsUpgrade && !installed ? <Alert variant="warning"><AlertTitle>Part of the Growth plan</AlertTitle><AlertDescription>Upgrade your plan to connect apps.</AlertDescription></Alert> : null}

        {!database ? <Alert role="note"><AlertDescription>This is the preview, so apps can&apos;t be connected here.</AlertDescription></Alert> : null}
        <DataSent lines={detail.dataSent} />

        {(!installed || replacing) ? <CredentialInputs detail={detail} register={register} errors={serverErrors} /> : null}
        {!replacing ? detail.settingFields.map((field) => (
          <SettingFieldInput key={field.key} field={field} control={control} error={serverErrors[`settings.${field.key}`]} />
        )) : null}
        {installed ? (
          <section aria-labelledby="activity-title" className="flex flex-col gap-2">
            <h3 id="activity-title" className="font-medium text-sm">Activity</h3>
            <Activity detail={detail} />
          </section>
        ) : null}
        {installed && detail.uninstallNote ? <p className="text-muted-foreground text-xs">When you remove it: {detail.uninstallNote}</p> : null}
      </DrawerPanel>
      <DrawerFooter className="flex-row items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="lg" onClick={replacing ? () => setReplacing(false) : onClose}>{replacing ? "Cancel" : "Close"}</Button>
        <div className="flex items-center gap-2">
          {installed && detail.state !== "uninstalling" ? (
            <RichMenu>
              <RichMenuTrigger render={<Button type="button" variant="outline" size="icon-lg" aria-label={`More for ${detail.name}`} />}><Ellipsis aria-hidden="true" /></RichMenuTrigger>
              <RichMenuContent>
                <RichMenuItem icon={<RefreshCw aria-hidden="true" />} onClick={() => void act(() => check.mutateAsync(), "Check queued", "Could not queue the check")}>Send a check</RichMenuItem>
                <RichMenuItem icon={<KeyRound aria-hidden="true" />} onClick={() => setReplacing(true)}>Replace the key</RichMenuItem>
                {detail.state === "paused"
                  ? <RichMenuItem icon={<PlayCircle aria-hidden="true" />} onClick={() => void act(() => status.mutateAsync({ status: "active", expectedVersion: detail.version ?? 1 }), "Turned on", "Could not turn it on")}>Turn on</RichMenuItem>
                  : detail.state === "active" ? <RichMenuItem icon={<PauseCircle aria-hidden="true" />} onClick={() => void act(() => status.mutateAsync({ status: "paused", expectedVersion: detail.version ?? 1 }), "Paused", "Could not pause")}>Pause</RichMenuItem> : null}
                <RichMenuItem destructive icon={<Trash2 aria-hidden="true" />} onClick={() => setRemoving(true)}>Remove app</RichMenuItem>
              </RichMenuContent>
            </RichMenu>
          ) : null}
          {detail.state !== "uninstalling" ? (
            <Button type="submit" size="lg" disabled={busy || !database || (detail.needsUpgrade && !installed)}>
              {busy ? <Spinner aria-hidden="true" /> : null}{!installed ? (busy ? "Connecting…" : "Connect") : replacing ? "Save new key" : busy ? "Saving…" : "Save changes"}
            </Button>
          ) : null}
        </div>
      </DrawerFooter>
      <AlertDialog open={removing} onOpenChange={setRemoving}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {detail.name}?</AlertDialogTitle>
            <AlertDialogDescription>It stops at once. Khanect Kalendr revokes the key where it can and deletes the saved key and choices. The activity log stays.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button type="button" variant="ghost" size="lg" />}>Keep it</AlertDialogClose>
            <Button type="button" variant="destructive" size="lg" disabled={remove.isPending} onClick={() => void act(async () => { await remove.mutateAsync(); setRemoving(false); onClose(); }, "Removing", "Could not remove it")}>Remove app</Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </form>
  );
}

/** One app's panel, a side drawer on wide screens and a bottom sheet on phones: what it does, connect, settings, remove. */
export function AppDrawer({ app, canInstall, database, onClose }: {
  /** The app to show, or null when the panel is closed. */
  app: AppCard | null;
  canInstall: boolean;
  /** False in the preview, where nothing is saved. */
  database: boolean;
  onClose: () => void;
}) {
  // The last app stays drawn while the panel slides away, so it does not empty first.
  const [last, setLast] = useState(app);
  if (app !== null && app !== last) setLast(app);
  const shown = app ?? last;
  return (
    <ResponsiveDrawer open={app !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <ResponsiveDrawerPopup>
        {shown === null ? null : shown.kind === "native" && canInstall
          ? <DrawerBody key={shown.key} appKey={shown.key} database={database} onClose={onClose} />
          : <InfoBody key={shown.key} app={shown} onClose={onClose} />}
      </ResponsiveDrawerPopup>
    </ResponsiveDrawer>
  );
}
