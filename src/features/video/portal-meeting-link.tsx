"use client";

import { Video } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { conferencingLabels } from "@/lib/conferencing";
import type { PortalMeeting } from "@/server/video/portal-meeting";

import { videoCall } from "./video-api";

/** "Join Google Meet" beside an upcoming visit in the customer portal. Renders nothing when there is no such link. */
export function PortalMeetingLink({ clinicSlug, visitId, status }: { clinicSlug: string; visitId: string; status: string }) {
  const [meeting, setMeeting] = useState<PortalMeeting | null>(null);
  const live = status === "booked" || status === "checked_in";

  useEffect(() => {
    if (!live) return;
    const controller = new AbortController();
    void videoCall<PortalMeeting | null>(`/api/portal/visits/${encodeURIComponent(clinicSlug)}/${encodeURIComponent(visitId)}/meeting`, { signal: controller.signal })
      .then(setMeeting)
      .catch(() => undefined);
    return () => controller.abort();
  }, [clinicSlug, visitId, live]);

  if (!live || !meeting?.joinUrl) return null;
  return (
    <Button variant="outline" size="sm" render={<a href={meeting.joinUrl} target="_blank" rel="noopener noreferrer" />}>
      <Video aria-hidden="true" />
      Join {conferencingLabels[meeting.app]}
    </Button>
  );
}
