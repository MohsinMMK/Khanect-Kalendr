import { Badge } from "@/components/ui/badge";
import { isAppInstalled, type AppCard, type AppState } from "@/lib/apps/catalog";

export function AppStateBadge({ state, size }: { state: AppState; size?: "default" | "lg" }) {
  switch (state) {
    case "active": case "connected": return <Badge variant="success" size={size}>Installed</Badge>;
    case "default": return <Badge variant="info" size={size}>Default</Badge>;
    case "needs_keys": return <Badge variant="warning" size={size}>Needs keys</Badge>;
    case "paused": return <Badge variant="secondary" size={size}>Paused</Badge>;
    case "failing": return <Badge variant="error" size={size}>Needs attention</Badge>;
    case "uninstalling": return <Badge variant="warning" size={size}>Removing</Badge>;
    case "unavailable": return <Badge variant="outline" size={size}>Not available</Badge>;
    default: return null;
  }
}

/** What the button on an app's card says. Choosing it always opens the app's panel. */
export function appActionLabel(app: AppCard, canInstall: boolean): "Install" | "Connect" | "Manage" | "Details" {
  if (app.state === "default" || app.state === "needs_keys" || app.state === "unavailable") return "Details";
  // A calendar is each person's own to connect; everything else is set up by whoever manages it.
  const mayChange = app.kind === "native" ? canInstall : app.calendar !== undefined || app.manage !== null;
  if (!mayChange) return "Details";
  if (isAppInstalled(app.state)) return "Manage";
  if (app.kind === "native") return "Install";
  return app.state === "not_connected" ? "Connect" : "Details";
}
