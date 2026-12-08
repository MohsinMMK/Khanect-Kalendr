"use client";

import { Info } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { useTerms } from "@/features/terms/business-profile-context";

import { ConferencingSelect } from "./conferencing-select";

/** The signed-in person's "Default video app": where their video visits happen unless the service says otherwise. */
export function ConferencingDefault({ preview = false }: { preview?: boolean }) {
  const t = useTerms();
  if (preview) {
    return (
      <Alert variant="info">
        <Info aria-hidden="true" />
        <AlertDescription>Video apps can be chosen once the business database is connected.</AlertDescription>
      </Alert>
    );
  }
  return (
    <ConferencingSelect
      id="conferencing-default"
      label="Default video app"
      unsetLabel="Not chosen (Khanect Kalendr video)"
      hint={`Used for your video ${t.appointments} when the ${t.service} has no app of its own. Google Meet and Teams links are made in the calendar your bookings are written to.`}
      blockUnavailable
    />
  );
}
