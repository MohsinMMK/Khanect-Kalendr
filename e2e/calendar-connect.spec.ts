import { spawn, type ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { expectAccessible, signIn } from "./support/journey";

const appUrl = process.env.KALENDR_APP_URL ?? "http://localhost:3100";

function runtimeEnv(): Record<string, string> {
  return Object.fromEntries(
    readFileSync(resolve(process.cwd(), process.env.KALENDR_E2E_STATE_DIR ?? ".e2e", "runtime.env"), "utf8")
      .split("\n")
      .filter((line) => line.includes("="))
      .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
  );
}

// The worker checks a new connection and lists its calendars. Its imports include "server-only" code, which the
// worker tsconfig empties, as e2e/support/worker.ts does. It runs on the same in-memory test
// calendars as the app (CALENDAR_PROVIDER_MODE=fake), so no real provider is contacted.
let worker: ChildProcess | undefined;

test.beforeAll(() => {
  const runtime = runtimeEnv();
  worker = spawn(resolve(process.cwd(), "node_modules/.bin/tsx"), ["--tsconfig", "e2e/support/tsconfig.worker.json", "src/worker/run.ts"], {
    cwd: process.cwd(),
    stdio: "ignore",
    env: {
      PATH: process.env.PATH,
      NODE_ENV: "development",
      KALENDR_WORKER_MODE: "local_capture",
      KALENDR_PREVIEW_MODE: "false",
      DATABASE_URL: runtime.DATABASE_URL,
      WORKER_DATABASE_URL: runtime.WORKER_DATABASE_URL,
      KALENDR_RECORDS_KEY: runtime.KALENDR_RECORDS_KEY,
      KALENDR_KEY_PROVIDER: runtime.KALENDR_KEY_PROVIDER,
      KALENDR_LOCAL_MASTER_KEY: runtime.KALENDR_LOCAL_MASTER_KEY,
      BETTER_AUTH_SECRET: runtime.BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: appUrl,
      CALENDAR_PROVIDER_MODE: "fake",
      LOG_LEVEL: "warn",
    },
  });
});

test.afterAll(() => {
  worker?.kill("SIGTERM");
});

const owner = "kalendr.owner@example.com";

/**
 * The server runs with CALENDAR_PROVIDER_MODE=fake in these tests, so "Connect" for Google goes
 * straight back to the profile page with a made-up account. No real calendar is contacted.
 */
test("a staff member connects a test Google calendar and chooses to block their availability", async ({ page }, testInfo) => {
  await signIn(page, owner, undefined, "/profile");
  await expect(page.getByRole("heading", { level: 2, name: "My calendars" })).toBeVisible();
  await expect(page.getByText("Test accounts", { exact: true })).toBeVisible();

  await page.getByRole("listitem").filter({ hasText: "Google Calendar" }).getByRole("link", { name: "Connect" }).click();
  await page.waitForURL(/\/profile/);

  const accounts = page.getByRole("list", { name: "Connected calendars" });
  await expect(accounts).toBeVisible();
  // The worker checks a new connection; the screen refreshes itself while it waits.
  await expect(accounts.getByText("Connected", { exact: true }).first()).toBeVisible({ timeout: 30_000 });

  // The primary calendar blocks availability from the start; the person ticks a second one.
  const work = accounts.getByRole("switch").nth(1);
  await expect(accounts.getByRole("switch").first()).toBeChecked();
  if (!(await work.isChecked())) await work.click();
  await expect(work).toBeChecked();
  await page.reload();
  await expect(page.getByRole("list", { name: "Connected calendars" }).getByRole("switch").nth(1)).toBeChecked();
  await expectAccessible(page, testInfo, "my calendars");
});

test("my calendars fits a 375px phone without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await signIn(page, owner, undefined, "/profile");
  await expect(page.getByRole("heading", { level: 2, name: "My calendars" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const buttons = page.getByRole("listitem").filter({ hasText: "Apple Calendar" }).getByRole("button", { name: "Connect", exact: true });
  const box = await buttons.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
});

/** iCloud is also an in-memory test calendar here: any well-formed app-specific password is accepted. */
test("a staff member connects Apple Calendar in two steps, subscribes with a link and picks a video app", async ({ page }, testInfo) => {
  await signIn(page, owner, undefined, "/profile");
  await expect(page.getByRole("heading", { level: 2, name: "My calendars" })).toBeVisible();

  // Apple: sign in first, then choose the calendars.
  const apple = page.getByRole("listitem").filter({ hasText: "Apple Calendar" });
  await apple.getByRole("button", { name: "Connect", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("link", { name: "Open account.apple.com" })).toHaveAttribute("href", /^https:\/\/account\.apple\.com\//);
  await dialog.getByLabel("Apple ID email").fill("staff@icloud.example");
  await dialog.getByLabel("App-specific password").fill("abcd efgh ijkl mnop");
  await dialog.getByRole("button", { name: "Find my calendars" }).click();
  await expect(dialog.getByRole("heading", { name: "Choose your calendars" })).toBeVisible();
  await expect(dialog.getByRole("combobox", { name: "Write new bookings to" })).toBeVisible();
  await expect(dialog.getByRole("checkbox")).toHaveCount(2);
  await expectAccessible(page, testInfo, "choose apple calendars");
  await dialog.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Choose your calendars" })).toBeHidden();
  const accounts = page.getByRole("list", { name: "Connected calendars" });
  await expect(accounts.getByText("Apple Calendar")).toBeVisible();
  await expect(accounts.getByText(/read every 5 minutes/)).toBeVisible({ timeout: 30_000 });

  // The private feed: a one-tap subscribe button, a code to scan, and the choice to leave names out.
  const create = page.getByRole("button", { name: "Create link" });
  if (await create.isVisible()) await create.click();
  else {
    await page.getByRole("button", { name: "Make a new link" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Make a new link" }).click();
  }
  await expect(page.getByRole("link", { name: "Subscribe on this device" })).toHaveAttribute("href", /^webcal:\/\/.+\/api\/calendar-feed\/.+\.ics$/);
  await expect(page.getByRole("img", { name: /QR code that subscribes/ })).toBeVisible();
  const hideNames = page.getByRole("switch", { name: /names in this link/ });
  if (!(await hideNames.isChecked())) await hideNames.click();
  await expect(hideNames).toBeChecked();

  // Default video app: Khanect Kalendr video can always be chosen here; the card says what Meet and Teams still need.
  const video = page.getByRole("combobox", { name: "Default video app" });
  await video.scrollIntoViewIfNeeded();
  await video.click();
  await page.getByRole("option", { name: "Khanect Kalendr video", exact: true }).click();
  await expect(video).toContainText("Khanect Kalendr video");
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Default video app" })).toContainText("Khanect Kalendr video");
  await expect(page.getByRole("switch", { name: /names in this link/ })).toBeChecked();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await expectAccessible(page, testInfo, "apple, feed and video app");

  // Disconnected again: both screen sizes share one database, and a person may only connect three accounts.
  await page.getByRole("list", { name: "Connected calendars" }).getByRole("listitem").filter({ hasText: "Apple Calendar" }).getByRole("button", { name: "Disconnect" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByRole("list", { name: "Connected calendars" }).getByText("Apple Calendar", { exact: true })).toBeHidden();
});
