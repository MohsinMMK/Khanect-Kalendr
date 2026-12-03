"use client";

import { useState, type FormEvent } from "react";
import { CircleAlert } from "lucide-react";

import { draftsFromLinks, linksFromDrafts, SocialLinksEditor, type SocialLinkDraft } from "@/components/social/social-links-editor";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { Frame, FrameDescription, FrameFooter, FrameHeader, FramePanel, FrameTitle } from "@/components/ui/frame";
import { toastManager } from "@/components/ui/toast";
import { useTerms } from "@/features/terms/business-profile-context";

import { useCatalogLookups } from "./clinic-catalog";
import { staffMutation, useOptionalStaffSnapshot } from "./staff-snapshot-provider";

/** The business's own social and web links, shown as icons on its booking and team pages. */
export function SocialLinksSettings() {
  const catalog = useCatalogLookups();
  // Keyed by what is saved, so the editor starts again from the stored links after a save or a refresh.
  return <SocialLinksForm key={JSON.stringify(catalog.clinic.socialLinks ?? [])} />;
}

function SocialLinksForm() {
  const catalog = useCatalogLookups();
  const staff = useOptionalStaffSnapshot();
  const t = useTerms();
  const [drafts, setDrafts] = useState<SocialLinkDraft[]>(() => draftsFromLinks(catalog.clinic.socialLinks));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  if (!catalog.database) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyDescription>Links are saved on the {t.business} database. Start the local database to add them here.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const checked = linksFromDrafts(drafts);
    if (!checked.ok) {
      setDrafts(checked.drafts);
      return;
    }
    setPending(true);
    setError("");
    try {
      await staffMutation("/api/staff/clinic", "PATCH", { socialLinks: checked.links });
      await staff?.refresh();
      toastManager.add({ title: "Links saved", description: `${t.Customers} see them on your booking and team pages.`, type: "success" });
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "The links could not be saved.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Frame>
        <FrameHeader>
          <FrameTitle>{t.Business} links</FrameTitle>
          <FrameDescription>
            Where else {t.customers} can find you. Each link shows as its icon on your booking and team pages. Each person on the team adds their own links on their profile.
          </FrameDescription>
        </FrameHeader>
        <FramePanel className="flex flex-col gap-4">
          {error ? (
            <Alert variant="error">
              <CircleAlert aria-hidden="true" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <SocialLinksEditor value={drafts} onChange={setDrafts} disabled={pending} />
        </FramePanel>
        <FrameFooter className="flex justify-end">
          <Button type="submit" loading={pending}>Save links</Button>
        </FrameFooter>
      </Frame>
    </form>
  );
}
