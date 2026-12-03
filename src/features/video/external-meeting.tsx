"use client";

import { Copy, ExternalLink, Video } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toastManager } from "@/components/ui/toast";
import { conferencingLabels } from "@/lib/conferencing";
import type { ExternalMeetingView } from "@/lib/video-contracts";

export async function copyMeetingLink(url: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(url);
    toastManager.add({ title: "Link copied", type: "success" });
  } catch {
    toastManager.add({ title: "Could not copy", description: "Select the link and copy it.", type: "error" });
  }
}

/** What to say about a Meet or Teams call, for the person reading it. */
function words(meeting: ExternalMeetingView, audience: "customer" | "staff", customerName: string): { title: string; detail: string } {
  if (meeting.app === "none") {
    return audience === "staff"
      ? { title: "No video link on this booking", detail: `Send ${customerName} your own link.` }
      : { title: "Your link comes from us separately", detail: "We will send you the video link before your visit. Phone us if you have not received it." };
  }
  const label = conferencingLabels[meeting.app];
  if (meeting.joinUrl) {
    return audience === "staff"
      ? { title: `${label} call`, detail: `${customerName} has the same link. They may ask to be let in when they join.` }
      : { title: `Your call is on ${label}`, detail: "Join at the time of your visit. You may be asked to wait until you are let in." };
  }
  if (meeting.awaitingApproval && audience === "customer") {
    return { title: "Your link arrives once your booking is confirmed", detail: "We will email it to you. This page shows it too." };
  }
  return { title: `Your ${label} link is being made`, detail: "This usually takes under a minute. It appears here by itself." };
}

/** The join button and the address of a Meet or Teams call, or what is happening while there is none. */
export function ExternalMeeting({ meeting, audience, customerName = "the customer" }: {
  meeting: ExternalMeetingView;
  audience: "customer" | "staff";
  customerName?: string;
}) {
  const { title, detail } = words(meeting, audience, customerName);
  const url = meeting.joinUrl;
  return (
    <section aria-label={title} className="flex flex-col items-start gap-3 rounded-xl border bg-card p-4">
      <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-full bg-accent text-muted-foreground"><Video className="size-5" /></span>
      <h2 className="font-medium text-base">{title}</h2>
      <p role="status" className="text-muted-foreground text-sm">{detail}</p>
      {url && meeting.app !== "none" ? (
        <>
          <p className="break-all font-mono text-xs">{url}</p>
          <div className="flex flex-nowrap items-center gap-2">
            <Button size="lg" render={<a href={url} target="_blank" rel="noopener noreferrer" />}>
              Join {conferencingLabels[meeting.app]}<ExternalLink aria-hidden="true" />
            </Button>
            <Button size="lg" variant="outline" onClick={() => void copyMeetingLink(url)}><Copy aria-hidden="true" />Copy link</Button>
          </div>
        </>
      ) : null}
    </section>
  );
}
