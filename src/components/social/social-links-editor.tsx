"use client";

import { useId, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  maxSocialLinks,
  normaliseSocialUrl,
  socialPlatformList,
  socialPlatforms,
  type SocialLink,
  type SocialPlatformId,
} from "@/lib/social-links";

import { BrandIcon } from "./brand-icon";

/** One link as it is being typed. `text` is a handle, a number or a full link; `label` names a website link. */
export interface SocialLinkDraft {
  key: string;
  platform: SocialPlatformId;
  text: string;
  label: string;
  error?: string;
}

// Random, not a counter: a counter restarts when the module reloads and two rows could then share a key.
const newKey = () => `link-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;

export function draftsFromLinks(links: SocialLink[] | undefined): SocialLinkDraft[] {
  return (links ?? []).map((link) => ({ key: newKey(), platform: link.platform, text: link.url, label: link.label ?? "" }));
}

/**
 * Checks every draft. On success, the links to save in order; otherwise the drafts with their problems marked.
 * Blank rows are dropped, so an added-then-forgotten row never blocks a save.
 */
export function linksFromDrafts(drafts: SocialLinkDraft[]): { ok: true; links: SocialLink[] } | { ok: false; drafts: SocialLinkDraft[] } {
  const kept = drafts.filter((draft) => draft.text.trim() || (draft.platform === "website" && draft.label.trim()));
  let failed = false;
  const links: SocialLink[] = [];
  const checked = kept.map((draft): SocialLinkDraft => {
    const result = normaliseSocialUrl(draft.platform, draft.text);
    if (!result.ok) {
      failed = true;
      return { ...draft, error: result.message };
    }
    if (draft.platform === "website" && !draft.label.trim()) {
      failed = true;
      return { ...draft, error: "Give this link a name, like Portfolio or Shop." };
    }
    links.push({ platform: draft.platform, url: result.url, ...(draft.platform === "website" ? { label: draft.label.trim() } : {}) });
    return { ...draft, error: undefined };
  });
  return failed ? { ok: false, drafts: checked } : { ok: true, links };
}

const platformItems = socialPlatformList.map((platform) => ({ value: platform.id, label: platform.name }));

/**
 * Add, change, order and remove profile links. Each row is a platform and what to link to: a handle like
 * @asha works as well as a full link, and it is turned into the platform's https link on save.
 */
export function SocialLinksEditor({ value, onChange, disabled }: {
  value: SocialLinkDraft[];
  onChange: (next: SocialLinkDraft[]) => void;
  disabled?: boolean;
}) {
  const update = (key: string, patch: Partial<SocialLinkDraft>) =>
    onChange(value.map((draft) => (draft.key === key ? { ...draft, ...patch, error: undefined } : draft)));
  const move = (index: number, by: -1 | 1) => {
    const next = [...value];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item!);
    onChange(next);
  };
  // A row added from the menu takes the cursor, so the handle can be typed straight away.
  const [added, setAdded] = useState<string | null>(null);
  const add = (platform: SocialPlatformId) => {
    const key = newKey();
    setAdded(key);
    onChange([...value, { key, platform, text: "", label: "" }]);
  };
  const full = value.length >= maxSocialLinks;
  // DOM ids come from useId, not the draft keys, so the server and the browser render the same ids.
  const idPrefix = useId();

  return (
    <div className="@container flex flex-col gap-3">
      {value.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-6 text-center text-muted-foreground text-sm">No links yet. Add Instagram, WhatsApp, a website or anything else people should find.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {value.map((draft, index) => {
            const platform = socialPlatforms[draft.platform];
            const fieldId = `${idPrefix}-${index}`;
            return (
              <li key={draft.key} className="flex flex-col gap-2 rounded-lg border bg-background p-3 @lg:flex-row @lg:items-start">
                <Select
                  items={platformItems}
                  value={draft.platform}
                  disabled={disabled}
                  onValueChange={(next: SocialPlatformId | null) => {
                    if (next) update(draft.key, { platform: next });
                  }}
                >
                  <SelectTrigger aria-label={`Link ${index + 1} platform`} className="@lg:w-44">
                    <BrandIcon platform={draft.platform} className="text-muted-foreground" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectPopup>
                    {socialPlatformList.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        <span className="flex items-center gap-2">
                          <BrandIcon platform={item.id} className="text-muted-foreground" />
                          {item.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Field invalid={Boolean(draft.error)}>
                    <FieldLabel htmlFor={fieldId} className="sr-only">{`${platform.name} link`}</FieldLabel>
                    <Input
                      id={fieldId}
                      autoFocus={draft.key === added}
                      value={draft.text}
                      disabled={disabled}
                      placeholder={platform.placeholder}
                      inputMode={draft.platform === "whatsapp" ? "tel" : "url"}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      maxLength={300}
                      aria-invalid={draft.error ? true : undefined}
                      onChange={(event) => update(draft.key, { text: event.target.value })}
                    />
                    {draft.error ? <FieldError match>{draft.error}</FieldError> : null}
                  </Field>
                  {draft.platform === "website" ? (
                    <Field>
                      <FieldLabel htmlFor={`${fieldId}-label`} className="sr-only">Link name</FieldLabel>
                      <Input
                        id={`${fieldId}-label`}
                        value={draft.label}
                        disabled={disabled}
                        placeholder="Name, like Portfolio or Shop"
                        maxLength={40}
                        onChange={(event) => update(draft.key, { label: event.target.value })}
                      />
                    </Field>
                  ) : null}
                </div>
                <div className="flex shrink-0 gap-1 self-end @lg:self-start">
                  <Button type="button" variant="ghost" size="icon" disabled={disabled || index === 0} aria-label={`Move ${platform.name} link up`} onClick={() => move(index, -1)}>
                    <ArrowUp aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" disabled={disabled || index === value.length - 1} aria-label={`Move ${platform.name} link down`} onClick={() => move(index, 1)}>
                    <ArrowDown aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" disabled={disabled} aria-label={`Remove ${platform.name} link`} onClick={() => onChange(value.filter((item) => item.key !== draft.key))}>
                    <X aria-hidden="true" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Menu>
          <MenuTrigger render={<Button type="button" variant="outline" disabled={disabled || full} />}>
            <Plus aria-hidden="true" />
            Add link
          </MenuTrigger>
          <MenuPopup align="start">
            {socialPlatformList.map((item) => (
              <MenuItem key={item.id} onClick={() => add(item.id)}>
                <BrandIcon platform={item.id} />
                {item.name}
              </MenuItem>
            ))}
          </MenuPopup>
        </Menu>
        <p className="text-muted-foreground text-xs">
          {full ? `That is the most links (${maxSocialLinks}).` : "On a phone, links open the app when it is installed."}
        </p>
      </div>
    </div>
  );
}
