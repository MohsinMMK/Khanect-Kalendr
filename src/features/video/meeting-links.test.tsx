/** @vitest-environment jsdom */

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { JoinVideoLink } from "./join-video-link";
import { PortalMeetingLink } from "./portal-meeting-link";
import { StaffMeetingLink } from "./staff-meeting-link";

const meet = "https://meet.google.com/abc-defg-hij";
const answering = (data: unknown) => {
  const mock = vi.fn(async () => Response.json({ data }));
  vi.stubGlobal("fetch", mock);
  return mock;
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("the video link on a booking", () => {
  it("gives staff the address and a way to copy it", async () => {
    const mock = answering({ state: "open", meeting: { app: "google_meet", joinUrl: meet, awaitingApproval: false } });
    render(<StaffMeetingLink appointmentId="a1" deliveryMode="video" />);
    expect(await screen.findByRole("link", { name: meet })).toHaveAttribute("href", meet);
    expect(screen.getByRole("button", { name: "Copy video link" })).toBeInTheDocument();
    expect(mock).toHaveBeenCalledWith("/api/staff/appointments/a1/video", expect.anything());
  });

  it("shows staff nothing for a visit in person, and asks nothing", () => {
    const mock = answering(null);
    const { container } = render(<StaffMeetingLink appointmentId="a1" deliveryMode="in_person" />);
    expect(container).toBeEmptyDOMElement();
    expect(mock).not.toHaveBeenCalled();
  });

  it("offers the signed-in customer the meeting for a confirmed visit only", async () => {
    const mock = answering({ app: "microsoft_teams", joinUrl: "https://teams.microsoft.com/l/meetup-join/abc" });
    render(<PortalMeetingLink clinicSlug="lotus" visitId="v1" status="booked" />);
    expect(await screen.findByRole("link", { name: /Join Microsoft Teams/ })).toHaveAttribute("href", "https://teams.microsoft.com/l/meetup-join/abc");
    expect(mock).toHaveBeenCalledWith("/api/portal/visits/lotus/v1/meeting", expect.anything());
    cleanup();
    mock.mockClear();
    render(<PortalMeetingLink clinicSlug="lotus" visitId="v1" status="requested" />);
    expect(mock).not.toHaveBeenCalled();
  });

  it("sends the manage page's button straight to the meeting", async () => {
    answering({ state: "open", meeting: { app: "google_meet", joinUrl: meet, awaitingApproval: false } });
    render(<JoinVideoLink manageToken="tok" />);
    expect(await screen.findByRole("link", { name: /Join Google Meet/ })).toHaveAttribute("href", meet);
  });

  it("hides the manage page's button when the booking has no link", async () => {
    const mock = answering({ state: "open", meeting: { app: "none", joinUrl: null, awaitingApproval: false } });
    const { container } = render(<JoinVideoLink manageToken="tok" />);
    await waitFor(() => expect(mock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
