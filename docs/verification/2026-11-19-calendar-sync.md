# Calendar sync (feature 16), verification note

Date: 19 November 2026. Built against the in-memory fake adapter and scripted transports. No real Google, Outlook or iCloud account was contacted.

## What was run

- Unit tests: privacy text, busy-time planning, outside-change classification, OAuth state signing, feed tokens, merged busy time, permissions, environment rules, webhook route answers (bad token 401, validation token echo, wrong `clientState` 401).
- Database tests (`src/server/calendar-sync.integration.test.ts`, on a throwaway PostgreSQL with the non-owner roles): every Done-when below, plus cross-business isolation on all eight new tables, webhook dedupe, two reads at once, sealed logins and key rotation, the web role refused the worker's lookup function.
- Browser: "My calendars" at desktop width and 375px against a local database with `CALENDAR_PROVIDER_MODE=fake`: connect Google (test account), the worker verifies it, the primary calendar blocks availability, "Write new bookings to" persists, no sideways scroll, 44px buttons.

## Done when

| Done-when | Result |
| --- | --- |
| An event added in Google removes that slot from the public booking page after a webhook-triggered read | Passed (also refuses the booking itself) |
| A Khanect Kalendr booking appears in Outlook and moves when rescheduled | Passed (also removed on cancel; text follows the setting) |
| Deleting the event in the calendar raises "Needs a person" and does not cancel the appointment | Passed (both actions work) |
| A revoked token shows "Needs reconnecting" and booking still works | Passed |
| A channel about to expire is renewed by the job | Passed |

## Not done

- No real provider. Needs the owner's Google OAuth client and Microsoft app registration (`.env.example`).
- The Playwright spec `e2e/calendar-connect.spec.ts` typechecks and lints but was not run (no Docker here).

## 28 November 2026: Meet, Teams, Apple and invites that update in place

Built against the in-memory fake calendars and scripted transports. **No real Google, Microsoft or iCloud account was contacted. Meet, Teams, iCloud and mail-app behaviour all still need real keys and a real test.**

### How a link reaches the customer

Meet and Teams links are made by the calendar write, which runs after the booking is saved, so the confirmation usually goes out first. The confirmation does not wait.

1. A message sent before the link exists carries the booking's own join page (`/visit/<token>`). That page, the manage page button and the staff call page show the meeting as soon as there is one, so nothing sent early is wrong.
2. The transaction that stores the link also queues `meeting.link_ready`, deduplicated per booking: one "Your video call link is ready" email with the direct link and an updated `.ics`.
3. Later emails and `.ics` files carry the direct link.

A retry never makes a second meeting: the Google event id, the Graph `transactionId` and the conference `requestId` come from the booking, a meeting is requested only while the booking has no link, and a stored link is reused if the event is made again.

### What was run

- `pnpm check` (lint, types, unit tests, web, worker and extension builds).
- Adapter tests: `conferenceDataVersion=1` and `createRequest` bodies, `createRequest.status` pending, success and failure, same ids on a retry, `isOnlineMeeting` bodies, join address reading, no body rewrite on a Teams update.
- Calendar files: `REQUEST` and `CANCEL` with organiser, attendee, stable UID and rising `SEQUENCE`; downloads stay `PUBLISH`; feed refresh headers and cancelled rows; guest copies.
- Apple: refused, blocked, unreachable and empty accounts; nothing saved on failure; pasted password formats; tsdav's 401 and 403 wording.
- Database tests on PostgreSQL 18.6 (`src/server/video/meetings.integration.test.ts`, with the calendar, wording, video and email files): link pending then stored and sent once, kept across a reschedule, one meeting after a lost save, Teams refusal and repeated outage falling back to Khanect Kalendr video, person default, offering video with Khanect Kalendr video off, another business refused, feed with hidden names and cancelled rows, Apple choices kept by the worker.
- Browser (`e2e/calendar-connect.spec.ts`, production build, desktop and phone, accessibility scan): Google connect, two-step Apple connect, subscribe button and QR code, hide names, default video app. Screenshots checked for these and for the service editor's "Video app" field. Not clicked through in a browser: the join pages for a Meet or Teams booking, the link in the staff booking page and the portal.

### Not done, and known limits

- Real providers: needs the Google OAuth client, the Microsoft app registration and an Apple ID with an app-specific password. Not checked on real devices: `webcal://` and QR subscribe, and how Apple Mail, Gmail and Outlook treat the invites.
- Customers are not added as guests on the Google or Outlook event, so they may wait in the meeting's lobby until the host lets them in.
- A booking moved to another team member keeps its first link, which still belongs to the first person's account. Make a new booking if the new person must be the host.
- Teams needs a work or school account; others fall back to Khanect Kalendr video. Description changes are not written to a Teams booking's event, because rewriting the body turns the meeting off.
- The Teams behaviour on a repeated `transactionId` follows Microsoft's documentation and was not observed.
- A declined or expired request sends `CANCEL`; a booking marked "entered in error" sends no email, so its invite stays in the customer's calendar.
- With Khanect Kalendr video off (production today), a video booking with someone who cannot host the chosen meeting is stored as "no video link" and **no staff alert is raised**. The alert covers only a meeting that was tried and failed.
- The "Your video call link is ready" message is email only. A customer without email gets the link through the booking's join page (in text and WhatsApp reminders that use `{join_link}`) and the manage page.
- Declined, expired and cancelled bookings on a service that hides its address until approval leave the place out of the emailed calendar file.

### Database test failures seen while verifying

- `services-admin.integration.test.ts` fails on `master` and here: it reads a column `audit_events` does not have.
- Webhook (and once app) tests failed in some long combined runs on this branch: 3 of 12 runs that included `meetings.integration.test.ts` (the last 9 did not fail; several of those had extra logging or a slightly different file list). Without that file: 0 of 1 on this branch and 0 of 1 on `master`. The three files pass alone and in a fixed order (meetings, apps, webhooks). In the failing runs the first webhook delivery found nothing to claim. **The cause was not found, and the new test file is not ruled out.** The final run of `scripts/verify-postgres18.sh`, which now lists the new file, passed (44 files, 343 tests).
