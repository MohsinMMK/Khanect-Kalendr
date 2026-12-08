import { describe, expect, it } from "vitest";

import { calendarMethod, createAppointmentCalendar, createFeedCalendar } from "@/server/icalendar";

describe("createAppointmentCalendar", () => {
  it("exports a privacy-safe, updateable iCalendar event", () => {
    const calendar = createAppointmentCalendar(
      {
        appointmentId: "appointment_123",
        version: 3,
        status: "booked",
        startsAt: "2026-08-31T04:30:00.000Z",
        endsAt: "2026-08-31T05:00:00.000Z",
        clinicName: "Indiranagar Dental",
        clinicPhone: "+91 80 4000 2211",
        serviceName: "Dental consultation",
        practitionerName: "Dr. Meera Shah",
        locationName: "Indiranagar Clinic",
        locationAddress: "100 Feet Road",
        locationCity: "Bengaluru",
      },
      new Date("2026-08-30T12:00:00.000Z"),
    );

    expect(calendar).toContain("UID:appointment_123@kalendr.app");
    expect(calendar).toContain("DTSTAMP:20260830T120000Z");
    expect(calendar).toContain("DTSTART:20260831T043000Z");
    expect(calendar).toContain("SEQUENCE:3");
    expect(calendar).toContain("STATUS:CONFIRMED");
    expect(calendar).not.toMatch(/patient|token|email/i);
    expect(calendar.endsWith("\r\n")).toBe(true);
  });

  it("uses the business's own title and keeps the usual contact line when only a title is set (feature 50)", () => {
    const calendar = createAppointmentCalendar({
      appointmentId: "appointment_9", version: 1, status: "booked", startsAt: "2026-08-31T04:30:00.000Z", endsAt: "2026-08-31T05:00:00.000Z",
      clinicName: "Glow Salon", clinicPhone: "+91 80 4000 2211", serviceName: "Haircut", practitionerName: "Priya",
      locationName: "", locationAddress: "", locationCity: "", entry: { title: "Haircut with Priya, (Khanect Kalendr)", description: null },
    });
    expect(calendar).toContain("SUMMARY:Haircut with Priya\\, (Khanect Kalendr)");
    expect(calendar.replace(/\r\n /g, "")).toMatch(/DESCRIPTION:Appointment with Priya\. For changes\\, contact Glow Salon at \+91 80 4000 2211\./);
  });
});

describe("invites that update the event a mail app already has", () => {
  const base = {
    appointmentId: "appointment_123", status: "booked" as const, startsAt: "2026-08-31T04:30:00.000Z", endsAt: "2026-08-31T05:00:00.000Z",
    clinicName: "Indiranagar \"Dental\"", clinicPhone: "+91 80 4000 2211", serviceName: "Consultation", practitionerName: "Dr. Shah",
    locationName: "Indiranagar", locationAddress: "100 Feet Road", locationCity: "Bengaluru",
    invite: { organizer: { name: "Indiranagar \"Dental\"", email: "desk@example.test" }, attendee: { email: "priya@example.com" } },
  };
  const unfolded = (text: string) => text.replace(/\r\n /g, "");

  it("sends REQUEST with the same UID and a rising SEQUENCE when the booking moves", () => {
    const first = unfolded(createAppointmentCalendar({ ...base, version: 1 }));
    const moved = unfolded(createAppointmentCalendar({ ...base, version: 2, startsAt: "2026-09-01T04:30:00.000Z", endsAt: "2026-09-01T05:00:00.000Z" }));
    for (const file of [first, moved]) {
      expect(file).toContain("METHOD:REQUEST");
      expect(file).toContain("UID:appointment_123@kalendr.app");
      expect(file).toContain("STATUS:CONFIRMED");
      expect(file).toContain("ORGANIZER;CN=\"Indiranagar  Dental\":mailto:desk@example.test");
      expect(file).toContain("ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE:mailto:priya@example.com");
    }
    expect(first).toContain("SEQUENCE:1");
    expect(moved).toContain("SEQUENCE:2");
    expect(moved).toContain("DTSTART:20260901T043000Z");
  });

  it.each(["cancelled", "declined", "expired"] as const)("sends CANCEL for a %s booking", (status) => {
    const input = { ...base, status, version: 3 };
    const file = unfolded(createAppointmentCalendar(input));
    expect(calendarMethod(input)).toBe("CANCEL");
    expect(file).toContain("METHOD:CANCEL");
    expect(file).toContain("STATUS:CANCELLED");
    expect(file).toContain("SEQUENCE:3");
    expect(file).toContain("UID:appointment_123@kalendr.app");
  });

  it("stays a plain PUBLISH download without an invite, or when an address could break the file", () => {
    const { invite, ...download } = base;
    expect(createAppointmentCalendar({ ...download, version: 1 })).toContain("METHOD:PUBLISH");
    const injected = createAppointmentCalendar({ ...base, version: 1, invite: { ...invite, attendee: { email: "a@b.test\r\nATTENDEE:mailto:x@y.test" } } });
    expect(injected).toContain("METHOD:PUBLISH");
    expect(injected).not.toContain("ATTENDEE");
  });

  it("puts a video call's address in the place, the description and the URL", () => {
    const file = unfolded(createAppointmentCalendar({ ...base, version: 1, joinUrl: "https://meet.google.com/abc-defg-hij" }));
    expect(file).toContain("LOCATION:https://meet.google.com/abc-defg-hij");
    expect(file).toContain("\\nJoin the video call: https://meet.google.com/abc-defg-hij");
    expect(file).toContain("URL:https://meet.google.com/abc-defg-hij");
  });
});

describe("the subscribe feed", () => {
  it("asks to be read every 15 minutes, keeps stable UIDs and marks cancelled bookings", () => {
    const feed = createFeedCalendar([
      { appointmentId: "a1", version: 2, status: "cancelled", startsAt: "2026-08-31T04:30:00.000Z", endsAt: "2026-08-31T05:00:00.000Z", summary: "Consultation" },
    ]);
    expect(feed).toContain("REFRESH-INTERVAL;VALUE=DURATION:PT15M\r\n");
    expect(feed).toContain("X-PUBLISHED-TTL:PT15M\r\n");
    expect(feed).toContain("METHOD:PUBLISH");
    expect(feed).toContain("UID:a1@kalendr.app");
    expect(feed).toContain("STATUS:CANCELLED");
    expect(feed).toContain("SEQUENCE:2");
  });
});
