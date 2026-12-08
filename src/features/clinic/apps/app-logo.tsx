import { Bot, Code2, CreditCard, Globe, KeyRound, MessageSquareText, Plug, Rss, Video, Webhook, type LucideIcon } from "lucide-react";
import type { ComponentType } from "react";
import { FaSlack } from "react-icons/fa6";
import { PiMicrosoftOutlookLogoFill, PiMicrosoftTeamsLogoFill } from "react-icons/pi";
import { SiGoogleanalytics, SiGooglecalendar, SiGooglemeet, SiHubspot, SiIcloud, SiWhatsapp, SiWordpress } from "react-icons/si";

import { cn } from "@/lib/utils";

type Mark = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }> | LucideIcon;

/** Each app's mark: the other product's own logo in its colour, or a plain icon for Khanect Kalendr's own features. */
const marks: Record<string, { Icon: Mark; color?: string }> = {
  "google-calendar": { Icon: SiGooglecalendar, color: "#4285F4" },
  "google-meet": { Icon: SiGooglemeet, color: "#00897B" },
  "google-analytics": { Icon: SiGoogleanalytics, color: "#E37400" },
  "microsoft-calendar": { Icon: PiMicrosoftOutlookLogoFill, color: "#0F6CBD" },
  "microsoft-teams": { Icon: PiMicrosoftTeamsLogoFill, color: "#5B5FC7" },
  "apple-calendar": { Icon: SiIcloud, color: "#3693F3" },
  slack: { Icon: FaSlack, color: "#611F69" },
  hubspot: { Icon: SiHubspot, color: "#FF5C35" },
  whatsapp: { Icon: SiWhatsapp, color: "#128C7E" },
  wordpress: { Icon: SiWordpress, color: "#21759B" },
  "calendar-feed": { Icon: Rss },
  "video-visits": { Icon: Video },
  "online-payments": { Icon: CreditCard },
  sms: { Icon: MessageSquareText },
  webhooks: { Icon: Webhook },
  "ai-assistants": { Icon: Bot },
  "website-embed": { Icon: Globe },
  "api-keys": { Icon: KeyRound },
  developer: { Icon: Code2 },
};

/** A logo on a white tile, so brand colours read the same in light and dark. */
export function AppLogo({ appKey, className }: { appKey: string; className?: string }) {
  const { Icon, color } = marks[appKey] ?? { Icon: Plug, color: undefined };
  return (
    <span
      aria-hidden="true"
      className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg border", color ? "bg-white" : "bg-muted text-foreground", className)}
      style={color ? { color } : undefined}
    >
      <Icon className="size-5" aria-hidden="true" />
    </span>
  );
}
