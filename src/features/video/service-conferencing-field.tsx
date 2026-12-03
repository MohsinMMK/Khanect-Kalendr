"use client";

import { useWatch, type Control, type FieldValues } from "react-hook-form";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { useTerms } from "@/features/terms/business-profile-context";

import { ConferencingSelect } from "./conferencing-select";

/**
 * "Video app" for one service, shown while the editor's "Video" way of meeting is ticked. Saves as soon as it is chosen,
 * so the service editor only places it: `<ServiceConferencingField serviceId={…} saves={…} control={…} />`.
 */
export function ServiceConferencingField<Values extends FieldValues>({ serviceId, saves = true, control }: { serviceId: string; saves?: boolean; control: Control<Values> }) {
  const t = useTerms();
  const options: unknown = useWatch({ control, name: "locationOptions" as never });
  const video = Array.isArray(options) && options.some((option: unknown) => typeof option === "object" && option !== null && "kind" in option && option.kind === "video");
  if (!video) return null;
  if (!saves) return <Alert variant="info"><AlertDescription>The video app is not saved in the preview.</AlertDescription></Alert>;
  return (
    <ConferencingSelect
      id={`conferencing-${serviceId}`}
      serviceId={serviceId}
      label="Video app"
      unsetLabel="Each person's default"
      hint={`For video bookings of this ${t.service}. Saves straight away. Bookings already made keep their link.`}
      blockUnavailable={false}
    />
  );
}
