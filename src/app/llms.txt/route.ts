import { homeQuestions } from "@/features/marketing/questions";
import { homePage, marketingPages } from "@/features/marketing/site-nav";
import { publicAppUrl } from "@/server/env";

// The app's address is read when it runs, not when it is built.
export const dynamic = "force-dynamic";

/** The public pages as plain text, for AI assistants (llmstxt.org). Built from what the pages themselves say. */
export function GET(): Response {
  const appUrl = publicAppUrl().replace(/\/+$/, "");
  const text = [
    "# Khanect Kalendr",
    "",
    `> ${homePage.description}`,
    "",
    "Khanect Kalendr is made by Khanect (https://khanect.com). It runs in the browser.",
    "",
    "## Product",
    "",
    `- [Overview](${appUrl}/): what it does and how it starts`,
    ...marketingPages.map((page) => `- [${page.label}](${appUrl}${page.href}): ${page.summary}`),
    "",
    "## For developers",
    "",
    `- [Developer reference](${appUrl}/developers): the REST API and webhooks`,
    "",
    "## For customers",
    "",
    `- [Find a business](${appUrl}/explore): businesses that chose to be listed, by city and type`,
    "",
    "## Questions",
    "",
    ...homeQuestions.flatMap(([question, answer]) => [`### ${question}`, "", answer, ""]),
    "## More",
    "",
    "- [Khanect's page about Kalendr](https://khanect.com/kalendr)",
    "",
  ].join("\n");
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
