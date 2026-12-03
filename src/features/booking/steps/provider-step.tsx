"use client";

import { UsersRound } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";

import ProfileCard from "@/components/profile-card/profile-card";
import { ProfileCardTags } from "@/components/profile-card/profile-card-tags";
import { Label } from "@/components/ui/label";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import type { Practitioner, Service } from "@/lib/domain";

import { useTerms } from "../../terms/business-profile-context";
import { AboutPerson, hasProfile } from "../person-tile";
import { ChoiceError, StepHeader } from "./step-header";

/** The whole card is the radio's label; the card's own corner button stays above it. */
function ChoiceCard({
  id,
  value,
  name,
  title,
  avatarUrl,
  placeholder,
  line,
  details,
  onPick,
}: {
  id: string;
  value: string;
  name: string;
  title?: string;
  avatarUrl?: string | null;
  placeholder?: ReactNode;
  line: string;
  details?: ReactNode;
  onPick: (event: MouseEvent<HTMLLabelElement>) => void;
}) {
  return (
    <div className="w-full max-w-[300px] justify-self-center rounded-[26px] has-focus-visible:ring-2 has-focus-visible:ring-ring has-data-checked:ring-2 has-data-checked:ring-primary">
      <ProfileCard
        name={name}
        title={title}
        avatarUrl={avatarUrl}
        placeholder={placeholder}
        headingLevel="h3"
        contactText=""
        handle={line}
        details={details}
        detailsLabel={`What ${name} offers`}
        overlay={
          <Label htmlFor={id} onClick={onPick} className="absolute inset-0 cursor-pointer rounded-[26px]">
            <span className="sr-only">
              <Radio id={id} value={value} />
              {line ? `${name}, ${line}` : name}
            </span>
          </Label>
        }
      />
    </div>
  );
}

/** "Who would you like to see?" "Anyone available" first, then one card per person. */
export function ProviderStep({
  people,
  services = [],
  value,
  error,
  onChange,
  onPick,
  nextFree,
}: {
  people: Practitioner[];
  /** The business's services, to show what each person offers on their card. */
  services?: Pick<Service, "id" | "name" | "practitionerIds" | "isActive" | "visibility">[];
  value?: string;
  error?: string;
  onChange: (practitionerId: string) => void;
  onPick: (event: MouseEvent<HTMLLabelElement>) => void;
  /** Free times in the next 14 days, already worded. `loading` shows a placeholder line; null keeps the plain descriptions. */
  nextFree?: { earliest: string | null; byPerson: Record<string, string>; loading?: boolean } | null;
}) {
  const t = useTerms();
  const loading = Boolean(nextFree?.loading);
  const loadingLine = "Checking times…";
  const title = "Who would you like to see?";
  const listed = services.filter((service) => service.isActive !== false && service.visibility !== "hidden");
  return (
    <div className="flex flex-col gap-5">
      <StepHeader title={title} />
      <RadioGroup
        id="practitioner-options"
        tabIndex={-1}
        aria-label={title}
        aria-describedby={error ? "practitioner-error" : undefined}
        value={value ?? null}
        onValueChange={(next) => onChange(next as string)}
        className="grid grid-cols-2 gap-3 outline-none sm:gap-4 lg:grid-cols-3"
      >
        <ChoiceCard
          id="practitioner-first-available"
          value="first_available"
          name="Anyone available"
          title={`Earliest time with any ${t.provider}`}
          placeholder={<UsersRound className="size-14" strokeWidth={1.5} />}
          line={loading ? loadingLine : nextFree ? (nextFree.earliest ? `Earliest: ${nextFree.earliest}` : "No openings soon") : "Soonest free time"}
          onPick={onPick}
        />
        {people.map((person) => {
          const offered = listed.filter((service) => service.practitionerIds.includes(person.id)).map((service) => service.name);
          const details =
            offered.length > 0 || hasProfile(person) ? (
              <ProfileCardTags heading={`${person.name} offers`} tags={offered}>
                {hasProfile(person) ? <div className="-ml-1"><AboutPerson person={person} /></div> : null}
              </ProfileCardTags>
            ) : undefined;
          return (
            <ChoiceCard
              key={person.id}
              id={`practitioner-${person.id}`}
              value={person.id}
              name={person.name}
              title={[person.title, person.specialty].filter(Boolean).join(" · ")}
              avatarUrl={person.photoUrl}
              line={loading ? loadingLine : nextFree ? (nextFree.byPerson[person.id] ? `Next free: ${nextFree.byPerson[person.id]}` : "No openings soon") : person.specialty || person.title || ""}
              details={details}
              onPick={onPick}
            />
          );
        })}
      </RadioGroup>
      <ChoiceError id="practitioner-error" error={error} />
    </div>
  );
}
