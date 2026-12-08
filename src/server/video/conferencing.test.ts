/** @vitest-environment node */
import { describe, expect, it } from "vitest";

import { meetingRequestId } from "@/worker/calendar/meeting";

import { usableApp } from "./conferencing";
import { customerJoinLink, staffJoinLink } from "./join-link";

describe("which video app a booking can use", () => {
  it("uses Meet and Teams only with the matching calendar", () => {
    expect(usableApp("google_meet", "google", true)).toBe("google_meet");
    expect(usableApp("microsoft_teams", "microsoft", true)).toBe("microsoft_teams");
    expect(usableApp("google_meet", "apple", true)).toBe("kalendr_video");
    expect(usableApp("microsoft_teams", "google", true)).toBe("kalendr_video");
    expect(usableApp("google_meet", null, true)).toBe("kalendr_video");
  });

  it("with Khanect Kalendr video off, falls back to what the calendar supports, else no link", () => {
    expect(usableApp("kalendr_video", "google", false)).toBe("google_meet");
    expect(usableApp("google_meet", "microsoft", false)).toBe("microsoft_teams");
    expect(usableApp("kalendr_video", "apple", false)).toBe("none");
  });

  it("respects 'no video link'", () => {
    expect(usableApp("none", "google", true)).toBe("none");
  });

  it("asks for each booking's meeting with the same request id every time", () => {
    expect(meetingRequestId("appt-1")).toBe(meetingRequestId("appt-1"));
    expect(meetingRequestId("appt-2")).not.toBe(meetingRequestId("appt-1"));
  });
});

describe("join links", () => {
  const origin = "https://app.example.test";
  const meet = { deliveryMode: "video", meetingProvider: "google_meet", meetingUrl: "https://meet.google.com/abc" };

  it("is the meeting once it exists, and the booking's join page until then", () => {
    expect(customerJoinLink(origin, "tok", meet)).toBe("https://meet.google.com/abc");
    expect(customerJoinLink(origin, "tok", { ...meet, meetingUrl: null })).toBe(`${origin}/visit/tok`);
    expect(customerJoinLink(origin, null, { ...meet, meetingUrl: null })).toBeNull();
    expect(staffJoinLink(origin, "a1", { ...meet, meetingProvider: "kalendr_video", meetingUrl: null })).toBe(`${origin}/visit/host/a1`);
  });

  it("is nothing for other visits and for 'no video link'", () => {
    expect(customerJoinLink(origin, "tok", { ...meet, deliveryMode: "in_person" })).toBeNull();
    expect(customerJoinLink(origin, "tok", { deliveryMode: "video", meetingProvider: "none", meetingUrl: null })).toBeNull();
  });
});
