"use client";

import { Copy, Video } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { conferencingLabels } from "@/lib/conferencing";
import type { StaffVideoView } from "@/lib/video-contracts";

import { copyMeetingLink } from "./external-meeting";
import { videoCall } from "./video-api";

/**
 * The Meet or Teams address on a booking's staff page. Renders nothing for other visits, for Khanect Kalendr video (its own
 * "Join video visit" button covers it), or when the link cannot be read.
 */
export function StaffMeetingLink({ appointmentId, deliveryMode }: { appointmentId: string; deliveryMode?: string | undefined }) {
  const [view, setView] = useState<StaffVideoView | null>(null);
  const video = deliveryMode === "video";
  const waiting = video && view?.state === "open" && view.meeting?.app !== "none" && view.meeting !== undefined && !view.meeting.joinUrl;

  useEffect(() => {
    if (!video) return;
    const controller = new AbortController();
    const load = () => videoCall<StaffVideoView>(`/api/staff/appointments/${encodeURIComponent(appointmentId)}/video`, { signal: controller.signal })
      .then(setView)
      .catch(() => undefined);
    void load();
    // A link still being made is asked for again until it appears.
    const timer = waiting ? window.setInterval(() => void load(), 5_000) : undefined;
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [appointmentId, video, waiting]);

  const meeting = view?.meeting;
  if (!video || !meeting || view.state !== "open") return null;
  const label = meeting.app === "none" ? "Video call" : conferencingLabels[meeting.app];
  const url = meeting.joinUrl;
  return (
    <section aria-label="Video link" className="flex items-center gap-3 rounded-xl border p-3">
      <Video aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-sm">{label}</p>
        {url
          ? <a href={url} target="_blank" rel="noopener noreferrer" className="block truncate text-sm underline underline-offset-2">{url}</a>
          : <p role="status" className="text-muted-foreground text-xs">{meeting.app === "none" ? "No link on this booking. Send your own." : "The link is being made."}</p>}
      </div>
      {url ? <Button variant="outline" size="icon" className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8" aria-label="Copy video link" onClick={() => void copyMeetingLink(url)}><Copy aria-hidden="true" /></Button> : null}
    </section>
  );
}
