/** @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import ProfileCard, { isDarkColor } from "./profile-card";
import { ProfileCardTags } from "./profile-card-tags";

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
});

describe("ProfileCard", () => {
  it("shows a person with their initials, links to their page and books with them", () => {
    render(
      <ProfileCard
        name="Dr Ayesha Siddiqua"
        title="Dermatologist"
        href="/b/b-one-clinic/team/p1"
        handle="Mon, 30 Nov, 10:00 am"
        status="Next free time"
        contactText="Book"
        contactLabel="Book with Dr Ayesha Siddiqua"
        contactIcon="calendar"
        contactHref="/book/b-one-clinic?person=p1"
        intro={false}
      />,
    );

    expect(screen.getByRole("heading", { level: 3, name: "Dr Ayesha Siddiqua" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dr Ayesha Siddiqua" })).toHaveAttribute("href", "/b/b-one-clinic/team/p1");
    expect(screen.getByRole("link", { name: "Book with Dr Ayesha Siddiqua" })).toHaveAttribute("href", "/book/b-one-clinic?person=p1");
    expect(screen.getByText("Mon, 30 Nov, 10:00 am")).toBeInTheDocument();
    expect(screen.getByText("Next free time")).toBeInTheDocument();
    expect(screen.getByText("AS")).toHaveAttribute("aria-hidden", "true");
    expect(document.querySelector("img")).toBeNull();
  });

  it("shows the photo instead of initials, and a button when there is no link", async () => {
    const onContact = vi.fn();
    render(<ProfileCard name="Dr Lakshmi Reddy" avatarUrl="/lakshmi.jpg" onContactClick={onContact} intro={false} />);

    expect(document.querySelector("img.profile-card__photo")).toHaveAttribute("src", "/lakshmi.jpg");
    expect(screen.queryByText("LR")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Contact Dr Lakshmi Reddy" }));
    expect(onContact).toHaveBeenCalledOnce();
  });

  it("follows the app theme unless one is chosen", () => {
    const { container, rerender } = render(<ProfileCard name="A B" intro={false} />);
    const card = container.querySelector(".profile-card") as HTMLElement;
    expect(card).toHaveAttribute("data-theme", "auto");
    expect(card.style.getPropertyValue("--pc-ink")).toBe("");

    rerender(<ProfileCard name="A B" theme="dark" intro={false} />);
    expect(card.style.getPropertyValue("--pc-ink")).toBe("#f4f4f5");
  });

  it("tells dark backdrop colours from light ones", () => {
    expect(isDarkColor("#111827")).toBe(true);
    expect(isDarkColor("#fff")).toBe(false);
    expect(isDarkColor("teal")).toBeNull();
  });
  it("opens what the person offers from the corner button, and closes it with Escape", async () => {
    const user = userEvent.setup();
    render(
      <ProfileCard
        name="Dr Kavya Rao"
        details={<ProfileCardTags heading="Dr Kavya Rao offers" tags={["Skin consultation", "Follow-up visit"]} />}
        detailsLabel="What Dr Kavya Rao offers"
      />,
    );
    const button = screen.getByRole("button", { name: "What Dr Kavya Rao offers" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    const panel = document.getElementById(button.getAttribute("aria-controls")!)!;
    expect(panel).not.toHaveAttribute("data-open");
    expect(panel).toHaveTextContent("Skin consultation");

    await user.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(panel).toHaveAttribute("data-open");

    await user.keyboard("{Escape}");
    expect(panel).not.toHaveAttribute("data-open");
  });
});
