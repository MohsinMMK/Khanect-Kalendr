"use client";

import { Fragment, useEffect, useRef, type RefObject } from "react";

import { OTPFieldInput, OTPFieldSeparator } from "@/components/ui/otp-field";

/**
 * The slots of a coss OTP field, split into two halves. The first slot takes the field's label and the others name
 * their place, as the coss compositions do.
 */
export function OTPSlots({
  length,
  autoFocus = false,
  autoCapitalize,
  firstSlotRef,
}: {
  length: number;
  autoFocus?: boolean;
  autoCapitalize?: "none" | "characters";
  firstSlotRef?: RefObject<HTMLInputElement | null>;
}) {
  return Array.from({ length }, (_, index) => (
    <Fragment key={index}>
      {/* A long code gets a shorter separator on a phone, so the slots keep the room. */}
      {index === length / 2 ? <OTPFieldSeparator className={length > 8 ? "max-sm:data-[orientation=horizontal]:w-1.5" : undefined} /> : null}
      <OTPFieldInput
        ref={index === 0 ? firstSlotRef : undefined}
        autoFocus={autoFocus && index === 0}
        autoCapitalize={autoCapitalize}
        aria-label={index === 0 ? undefined : `Character ${index + 1} of ${length}`}
      />
    </Fragment>
  ));
}

/**
 * The slots are disabled while a code is checked, which drops the keyboard focus. Call `refocus` when a check fails,
 * and the first slot takes focus again as soon as it is usable.
 */
export function useFirstSlotRefocus(disabled: boolean) {
  const firstSlotRef = useRef<HTMLInputElement>(null);
  const wanted = useRef(false);
  useEffect(() => {
    if (!wanted.current || disabled) return;
    wanted.current = false;
    firstSlotRef.current?.focus();
  });
  function refocus() {
    wanted.current = true;
  }
  return { firstSlotRef, refocus };
}
