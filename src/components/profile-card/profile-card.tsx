"use client";

/**
 * ProfileCard from React Bits (https://reactbits.dev), the JavaScript + CSS variant, typed and adapted:
 * - icons come from lucide-react, like the rest of the app, instead of Hugeicons;
 * - `theme="auto"` (the default) follows the app's light and dark mode;
 * - `href` makes the portrait open a page, `contactHref` makes the button a link;
 * - without a photo the tile shows the person's initials;
 * - `handle` is shown as given, with no "@" added;
 * - quieter by default: no foil at rest, a gentle tilt, no intro sweep;
 * - `details` (what the person does) opens over the portrait on hover, or from the corner button on touch;
 * - `overlay` covers the whole card, for a card that is itself a choice (the booking flow's radio label);
 * - `bio`, `stats` and `links` add a short about row under the portrait, as on a social profile: two lines of bio,
 *   up to three figures (empty ones are left out) and brand icons. The icons sit above `overlay`, so tapping one
 *   opens the link without choosing the card.
 * - `calendar` adds a row of free days above the footer, each one a link into the booking; it sits above `overlay`
 *   too, so a day opens without choosing the card.
 */

import Link from "next/link";
import { CalendarPlusIcon, InfoIcon, MailIcon, XIcon } from "lucide-react";
import { memo, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { SocialLinkIcons } from "@/components/social/social-link-icons";
import { practitionerInitials } from "@/lib/clinic-slug";
import type { SocialLink } from "@/lib/social-links";

import "./profile-card.css";

type Theme = "dark" | "light";
type Vars = Record<`--${string}`, string | number>;

const THEMES: Record<Theme, Vars> = {
  dark: {
    "--pc-frame": "rgba(39, 39, 42, 0.66)",
    "--pc-frame-edge": "rgba(255, 255, 255, 0.08)",
    "--pc-frame-highlight": "rgba(255, 255, 255, 0.07)",
    "--pc-frame-shadow": "0 22px 44px -20px rgba(0, 0, 0, 0.8), 0 6px 16px -8px rgba(0, 0, 0, 0.5)",
    "--pc-tile": "linear-gradient(180deg, #333336 0%, #27272a 100%)",
    "--pc-tile-edge": "rgba(255, 255, 255, 0.07)",
    "--pc-tile-highlight": "rgba(255, 255, 255, 0.12)",
    "--pc-tile-shadow": "0 4px 10px -4px rgba(0, 0, 0, 0.7)",
    "--pc-ink": "#f4f4f5",
    "--pc-muted": "rgba(244, 244, 245, 0.6)",
    "--pc-hover": "brightness(1.12)",
    "--pc-press": "brightness(0.8)",
    "--pc-shade": "rgba(0, 0, 0, 0.4)",
  },
  light: {
    "--pc-frame": "rgba(244, 244, 245, 0.8)",
    "--pc-frame-edge": "rgba(24, 24, 27, 0.07)",
    "--pc-frame-highlight": "rgba(255, 255, 255, 0.95)",
    "--pc-frame-shadow": "0 22px 44px -22px rgba(24, 24, 27, 0.3), 0 6px 16px -10px rgba(24, 24, 27, 0.16)",
    "--pc-tile": "linear-gradient(180deg, #ffffff 0%, #f7f7f7 100%)",
    "--pc-tile-edge": "rgba(24, 24, 27, 0.08)",
    "--pc-tile-highlight": "rgba(255, 255, 255, 1)",
    "--pc-tile-shadow": "0 4px 10px -5px rgba(24, 24, 27, 0.25)",
    "--pc-ink": "#27272a",
    "--pc-muted": "rgba(39, 39, 42, 0.6)",
    "--pc-hover": "brightness(0.97)",
    "--pc-press": "brightness(0.92)",
    "--pc-shade": "rgba(24, 24, 27, 0.14)",
  },
};

const FOILS: Record<Theme, Vars> = {
  dark: { "--pc-blend": "color-dodge", "--pc-holo-filter": "hue-rotate(0deg)", "--pc-sheen": "rgba(255, 255, 255, 0.16)" },
  light: { "--pc-blend": "multiply", "--pc-holo-filter": "invert(1) hue-rotate(180deg)", "--pc-sheen": "rgba(255, 255, 255, 0)" },
};

const GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='500' height='500'><filter id='g' x='0' y='0' width='100%' height='100%' color-interpolation-filters='sRGB'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0.55 0 0 0 -0.24 0.55 0 0 0 -0.24 0.55 0 0 0 -0.24 0 0 0 0 1'/></filter><rect width='100%' height='100%' filter='url(#g)'/></svg>",
)}")`;

const CONTACT_ICONS = { mail: MailIcon, calendar: CalendarPlusIcon } as const;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** True for a dark hex colour, false for a light one, null when it is not a hex colour. */
export function isDarkColor(color: string): boolean | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(color).trim());
  if (!match) return null;
  const hex = match[1]!.length === 3 ? match[1]!.replace(/./g, (digit) => digit + digit) : match[1]!;
  const [r, g, b] = [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.5;
}

export interface ProfileCardProps {
  /** Portrait shown on the card. Without one, the tile shows the initials of `name`. */
  avatarUrl?: string | null;
  /** Tileable pattern; the holo foil shows only through it. */
  iconUrl?: string;
  /** Small round image next to the handle. Hidden when not set. */
  miniAvatarUrl?: string;
  name?: string;
  title?: string;
  /** First footer line, shown as given. */
  handle?: string;
  /** Second footer line, after a coloured dot. */
  status?: string;
  statusColor?: string;
  contactText?: string;
  /** Turns the contact button into a link. */
  contactHref?: string;
  /** A name, not a component, so a server page can pass it. */
  contactIcon?: keyof typeof CONTACT_ICONS;
  /** Read out instead of "{contactText} {name}". */
  contactLabel?: string;
  onContactClick?: () => void;
  /** The portrait and name open this page. */
  href?: string;
  showUserInfo?: boolean;
  /** "auto" follows the app's light and dark mode. */
  theme?: Theme | "auto";
  backdropColor?: string;
  radius?: number;
  holo?: number;
  glare?: number;
  enableTilt?: boolean;
  tiltStrength?: number;
  parallax?: number;
  enableMobileTilt?: boolean;
  mobileTiltSensitivity?: number;
  intro?: boolean;
  /** Heading level of the name, so the card fits the page outline. */
  headingLevel?: "h2" | "h3" | "h4";
  /** Shown over the portrait on hover, and from a corner button on touch and keyboard. */
  details?: ReactNode;
  /** What the corner button says to screen readers, e.g. "What Dr Rao offers". */
  detailsLabel?: string;
  /** Laid over the whole card under the corner button, e.g. a radio label. */
  overlay?: ReactNode;
  /** Shown in the portrait when there is no photo, instead of the initials. */
  placeholder?: ReactNode;
  /** A line or two about the person, cut to two lines. */
  bio?: string | null;
  /** Up to three figures, like a rating or years of experience. Entries with no value are left out, and the row shows only with two or more. */
  stats?: ProfileCardStat[];
  /** Social and web links, shown as icons. */
  links?: SocialLink[];
  /** A row of free days (or a "see other days" button) between the about row and the footer. */
  calendar?: ReactNode;
  className?: string;
}

export interface ProfileCardStat { label: string; value: string | null | undefined }

interface Engine {
  aim: (nx: number, ny: number, on?: boolean) => void;
  release: () => void;
  write: () => void;
}

interface MotionPermission {
  requestPermission?: () => Promise<"granted" | "denied">;
}

function ProfileCard({
  avatarUrl = "",
  iconUrl,
  miniAvatarUrl,
  name = "",
  title = "",
  handle = "",
  status = "",
  statusColor = "#22c55e",
  contactText = "Contact",
  contactHref,
  contactIcon = "mail",
  contactLabel,
  onContactClick,
  href,
  showUserInfo = true,
  theme = "auto",
  backdropColor,
  radius = 16,
  holo = 0.25,
  glare = 0.2,
  enableTilt = true,
  tiltStrength = 5,
  parallax = 3,
  enableMobileTilt = false,
  mobileTiltSensitivity = 5,
  intro = false,
  headingLevel: Heading = "h3",
  details,
  detailsLabel,
  overlay,
  placeholder,
  bio,
  stats,
  links,
  calendar,
  className = "",
}: ProfileCardProps) {
  // A lone figure looks lost in its own box, so figures show only in twos or threes.
  const filled = (stats ?? []).filter((stat): stat is { label: string; value: string } => Boolean(stat.value)).slice(0, 3);
  const figures = filled.length > 1 ? filled : [];
  const hasLinks = Boolean(links && links.length > 0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const detailsId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const settingsRef = useRef({ enableTilt, tiltStrength, parallax, mobileTiltSensitivity, intro });
  useEffect(() => {
    settingsRef.current = { enableTilt, tiltStrength, parallax, mobileTiltSensitivity, intro };
    engineRef.current?.write();
  }, [enableTilt, tiltStrength, parallax, mobileTiltSensitivity, intro]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const size = { width: root.offsetWidth, height: root.offsetHeight };
    const x = { p: 0, v: 0, target: 0 };
    const y = { p: 0, v: 0, target: 0 };
    const light = { p: 0, target: 0 };
    let raf = 0;
    let last = 0;
    let slowUntil = 0;
    let touchId: number | null = null;

    const write = () => {
      const { enableTilt: tiltOn, tiltStrength: strength, parallax: depth } = settingsRef.current;
      const angle = tiltOn && !reduced ? strength : 0;
      const tilt = Math.min(1, Math.hypot(x.p, y.p));
      const style = root.style;
      style.setProperty("--pc-light-x", `${((x.p + 1) * 0.5 * size.width).toFixed(1)}px`);
      style.setProperty("--pc-light-y", `${((y.p + 1) * 0.5 * size.height).toFixed(1)}px`);
      style.setProperty("--pc-pointer-x", `${((x.p + 1) * 50).toFixed(2)}%`);
      style.setProperty("--pc-pointer-y", `${((y.p + 1) * 50).toFixed(2)}%`);
      style.setProperty("--pc-band-x", `${(50 + x.p * 15).toFixed(2)}%`);
      style.setProperty("--pc-band-y", `${(50 + y.p * 15).toFixed(2)}%`);
      style.setProperty("--pc-rotate-x", `${(y.p * angle).toFixed(3)}deg`);
      style.setProperty("--pc-rotate-y", `${(-x.p * angle).toFixed(3)}deg`);
      style.setProperty("--pc-shift-x", `${(x.p * (reduced ? 0 : depth)).toFixed(2)}px`);
      style.setProperty("--pc-shift-y", `${(y.p * (reduced ? 0 : depth)).toFixed(2)}px`);
      style.setProperty("--pc-reach", tilt.toFixed(4));
      style.setProperty("--pc-tilt", (tilt * light.p).toFixed(4));
      style.setProperty("--pc-active", light.p.toFixed(4));
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      const slow = now < slowUntil;
      const stiffness = slow ? 24 : 120;
      const damping = slow ? 9 : 16;
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        for (const axis of [x, y]) {
          axis.v += (stiffness * (axis.target - axis.p) - damping * axis.v) * h;
          axis.p += axis.v * h;
        }
      }
      const tau = light.target > light.p ? 0.18 : slow ? 0.9 : 0.45;
      light.p += (light.target - light.p) * (1 - Math.exp(-dt / tau));
      write();
      const moving =
        Math.abs(x.target - x.p) > 0.0005 ||
        Math.abs(y.target - y.p) > 0.0005 ||
        Math.abs(x.v) > 0.0005 ||
        Math.abs(y.v) > 0.0005 ||
        Math.abs(light.target - light.p) > 0.002;
      if (moving) {
        raf = requestAnimationFrame(frame);
      } else {
        x.p = x.target;
        y.p = y.target;
        light.p = light.target;
        write();
        raf = 0;
      }
    };

    const wake = () => {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const aim = (nx: number, ny: number, on = true) => {
      x.target = clamp(nx, -1, 1);
      y.target = clamp(ny, -1, 1);
      light.target = on ? 1 : 0;
      slowUntil = 0;
      wake();
    };

    const aimAt = (event: PointerEvent) => {
      const rect = root.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      aim(((event.clientX - rect.left) / rect.width) * 2 - 1, ((event.clientY - rect.top) / rect.height) * 2 - 1);
    };

    const release = () => aim(0, 0, false);

    const onEnter = (event: PointerEvent) => {
      if (event.pointerType === "mouse") aimAt(event);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "mouse" || event.pointerId === touchId) aimAt(event);
    };
    const onLeave = (event: PointerEvent) => {
      if (event.pointerType === "mouse") release();
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse") return;
      touchId = event.pointerId;
      aimAt(event);
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== touchId) return;
      touchId = null;
      release();
    };

    root.addEventListener("pointerenter", onEnter);
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerleave", onLeave);
    root.addEventListener("pointerdown", onDown);
    root.addEventListener("pointerup", onUp);
    root.addEventListener("pointercancel", onUp);

    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
      size.width = root.offsetWidth;
      size.height = root.offsetHeight;
      write();
    });
    observer?.observe(root);

    engineRef.current = { aim, release, write };

    if (settingsRef.current.intro && !reduced) {
      x.p = 0.62;
      y.p = -0.55;
      light.p = 1;
      slowUntil = performance.now() + 1400;
      write();
      wake();
    } else {
      write();
    }

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      root.removeEventListener("pointerenter", onEnter);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave);
      root.removeEventListener("pointerdown", onDown);
      root.removeEventListener("pointerup", onUp);
      root.removeEventListener("pointercancel", onUp);
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !enableMobileTilt) return;

    let listening = false;
    const onOrientation = (event: DeviceOrientationEvent) => {
      if (event.beta == null || event.gamma == null) return;
      const sensitivity = settingsRef.current.mobileTiltSensitivity;
      engineRef.current?.aim((event.gamma * sensitivity) / 150, ((event.beta - 20) * sensitivity) / 150);
    };
    const listen = () => {
      if (listening) return;
      listening = true;
      window.addEventListener("deviceorientation", onOrientation);
    };
    const onClick = () => {
      const Motion = window.DeviceOrientationEvent as unknown as MotionPermission | undefined;
      if (Motion && typeof Motion.requestPermission === "function") {
        Motion.requestPermission()
          .then((state) => {
            if (state === "granted") listen();
          })
          .catch(() => {});
      } else {
        listen();
      }
    };

    root.addEventListener("click", onClick);
    return () => {
      root.removeEventListener("click", onClick);
      window.removeEventListener("deviceorientation", onOrientation);
    };
  }, [enableMobileTilt]);

  const palette = theme === "auto" ? null : theme;
  const foil: Theme | null = backdropColor ? ((isDarkColor(backdropColor) ?? palette === "dark") ? "dark" : "light") : palette;
  const backdrop = backdropColor
    ? `linear-gradient(180deg, color-mix(in srgb, ${backdropColor}, #ffffff 12%) 0%, color-mix(in srgb, ${backdropColor}, #000000 18%) 100%)`
    : "var(--pc-tile)";
  const style: Vars = {
    ...(palette ? THEMES[palette] : {}),
    ...(foil ? FOILS[foil] : {}),
    "--pc-radius": `${Math.max(0, radius)}px`,
    "--pc-backdrop": backdrop,
    "--pc-holo": clamp(holo, 0, 1),
    "--pc-glare": clamp(glare, 0, 1),
    "--pc-parallax": `${Math.max(0, parallax)}px`,
    "--pc-status": statusColor,
    "--pc-grain": GRAIN,
    "--pc-pattern": iconUrl ? `url("${iconUrl}")` : "linear-gradient(#000, #000)",
    "--pc-pattern-size": iconUrl ? "180% auto" : "100% 100%",
    "--pc-holo-gain": iconUrl ? 1.25 : 0.75,
    // In auto mode the CSS turns the detail layers on for dark mode only.
    ...(foil ? { "--pc-holo-detail": iconUrl && foil === "dark" ? 1 : 0 } : { "--pc-holo-pattern": iconUrl ? 1 : 0 }),
  };

  const ContactIcon = CONTACT_ICONS[contactIcon];
  const contactName = contactLabel ?? (name ? `${contactText} ${name}` : contactText);
  const contactInner = (
    <>
      <ContactIcon aria-hidden="true" size={16} strokeWidth={1.8} />
      {contactText}
    </>
  );

  return (
    <div
      ref={rootRef}
      className={`profile-card ${className}`.trim()}
      data-theme={theme}
      style={style as CSSProperties}
      onKeyDown={detailsOpen ? (event) => {
        if (event.key === "Escape") setDetailsOpen(false);
      } : undefined}
    >
      <div className="profile-card__body">
        {/* With no photo and no brand colour the tile is a plain surface, so the name sits on it in the page's own text colours. */}
        <div className="profile-card__tile" data-plain={!avatarUrl && !backdropColor ? "" : undefined}>
          <span className="profile-card__sheen" />
          <span className="profile-card__holo">
            <span className="profile-card__holo-glow" />
            <span className="profile-card__holo-shift" />
          </span>
          {avatarUrl ? (
            // The photo moves with the tilt, which next/image's wrapper would get in the way of.
            // eslint-disable-next-line @next/next/no-img-element
            <img className="profile-card__photo" src={avatarUrl} alt="" loading="lazy" draggable={false} />
          ) : placeholder ? (
            <span className="profile-card__initials" aria-hidden="true">{placeholder}</span>
          ) : name ? (
            <span className="profile-card__initials" aria-hidden="true">
              {practitionerInitials(name).slice(0, 2)}
            </span>
          ) : null}
          {(name || title) && (
            <>
              <span className="profile-card__scrim" />
              <div className="profile-card__info">
                {name && (
                  <Heading className="profile-card__name">
                    {href ? <Link href={href}>{name}</Link> : name}
                  </Heading>
                )}
                {title && <p className="profile-card__title">{title}</p>}
              </div>
            </>
          )}
          {href ? <Link href={href} className="profile-card__hit" aria-hidden="true" tabIndex={-1} /> : null}
          <span className="profile-card__tile-rim" />
        </div>

        {bio || figures.length > 0 || hasLinks ? (
          <div className="profile-card__about">
            {bio ? <p className="profile-card__bio">{bio}</p> : null}
            {figures.length > 0 ? (
              <dl className="profile-card__stats" data-count={figures.length}>
                {figures.map((stat) => (
                  <div key={stat.label} className="profile-card__stat">
                    <dt>{stat.label}</dt>
                    <dd>{stat.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {hasLinks ? <SocialLinkIcons links={links} owner={name || undefined} brand className="profile-card__links" /> : null}
          </div>
        ) : null}

        {calendar ? <div className="profile-card__calendar">{calendar}</div> : null}

        {showUserInfo && (
          <div className="profile-card__footer">
            {miniAvatarUrl && (
              <span className="profile-card__avatar">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={miniAvatarUrl} alt="" loading="lazy" draggable={false} />
              </span>
            )}
            <div className="profile-card__meta">
              {handle && <span className="profile-card__handle">{handle}</span>}
              {status && <span className="profile-card__status">{status}</span>}
            </div>
            {contactText &&
              (contactHref ? (
                <Link href={contactHref} className="profile-card__contact" aria-label={contactName} onClick={onContactClick}>
                  {contactInner}
                </Link>
              ) : (
                <button type="button" className="profile-card__contact" onClick={onContactClick} aria-label={contactName}>
                  {contactInner}
                </button>
              ))}
          </div>
        )}

        {overlay ? <div className="profile-card__overlay">{overlay}</div> : null}

        {details ? (
          <>
            <button
              type="button"
              className="profile-card__more"
              aria-expanded={detailsOpen}
              aria-controls={detailsId}
              aria-label={detailsOpen ? "Close" : (detailsLabel ?? (name ? `What ${name} offers` : "More"))}
              onClick={() => setDetailsOpen((open) => !open)}
            >
              {detailsOpen ? <XIcon aria-hidden="true" size={15} /> : <InfoIcon aria-hidden="true" size={15} />}
            </button>
            <div
              id={detailsId}
              className="profile-card__details"
              data-open={detailsOpen ? "" : undefined}
            >
              {details}
            </div>
          </>
        ) : null}

        <span className="profile-card__glare" />
        <span className="profile-card__shade" />
        <span className="profile-card__rim" />
      </div>
    </div>
  );
}

export default memo(ProfileCard);
