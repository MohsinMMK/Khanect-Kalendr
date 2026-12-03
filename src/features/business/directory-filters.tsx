"use client";

import { SearchIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

/** The value every filter starts at: no narrowing. */
export const ALL = "all";

export interface FilterOption {
  value: string;
  label: string;
}

/** One dropdown filter; `anyLabel` is its "no filter" choice, e.g. "Any doctor". */
export function FilterSelect({ label, anyLabel, options, value, onChange }: {
  label: string;
  anyLabel: string;
  options: FilterOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  const items = [{ value: ALL, label: anyLabel }, ...options];
  return (
    <Select items={items} value={value} onValueChange={(next: string | null) => onChange(next ?? ALL)}>
      <SelectTrigger aria-label={label} className="min-w-0">
        <SelectValue />
      </SelectTrigger>
      <SelectPopup>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}

/**
 * The search box with the dropdown filters beside it: the dropdowns always share one row, under the search on
 * phones and tablets and next to it on desktop.
 */
export function FilterBar({ query, onQuery, placeholder, children }: {
  query: string;
  onQuery: (value: string) => void;
  placeholder: string;
  /** The dropdowns. Falsy children are skipped. */
  children?: ReactNode[];
}) {
  const selects = (children ?? []).filter(Boolean);
  return (
    <div className="flex flex-col gap-3 lg:flex-row">
      <InputGroup className="lg:flex-1">
        <InputGroupAddon>
          <SearchIcon aria-hidden="true" />
        </InputGroupAddon>
        <InputGroupInput type="search" value={query} onChange={(event) => onQuery(event.target.value)} placeholder={placeholder} aria-label={placeholder} />
      </InputGroup>
      {selects.length > 0 ? (
        <div className={cn("grid gap-3", selects.length > 1 ? "grid-cols-2 lg:w-md" : "grid-cols-1 lg:w-56")}>{selects}</div>
      ) : null}
    </div>
  );
}

/** A scrolling row of chips, one per group, with "All" first. */
export function FilterChips({ label, groups, value, onChange }: {
  label: string;
  groups: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  if (groups.length === 0) return null;
  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <ToggleGroup
        aria-label={label}
        value={[value]}
        onValueChange={(next) => onChange(next[0] ?? ALL)}
        variant="outline"
        className="w-max flex-nowrap gap-2 *:rounded-full! *:border-s! *:before:rounded-full!"
      >
        {[ALL, ...groups].map((item) => (
          <ToggleGroupItem key={item} value={item} size="sm" className="shrink-0">
            {item === ALL ? "All" : item}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

/** "3 doctors of 4" with a Clear filters button while anything is narrowed. */
export function ResultCount({ shown, total, one, many, filtered, onClear }: {
  shown: number;
  total: number;
  one: string;
  many: string;
  filtered: boolean;
  onClear: () => void;
}) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-3">
      <p className="text-muted-foreground text-sm" aria-live="polite">
        {shown} {shown === 1 ? one : many}
        {filtered ? ` of ${total}` : ""}
      </p>
      {filtered ? <Button variant="ghost" size="sm" onClick={onClear}>Clear filters</Button> : null}
    </div>
  );
}

/** Shown when the filters leave nothing. */
export function NoMatches({ many, onClear }: { many: string; onClear: () => void }) {
  return (
    <Empty className="rounded-xl border border-dashed">
      <EmptyHeader>
        <EmptyTitle>No {many} match</EmptyTitle>
        <EmptyDescription>Try another word, or clear the filters to see everything.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" onClick={onClear}>Clear filters</Button>
      </EmptyContent>
    </Empty>
  );
}
