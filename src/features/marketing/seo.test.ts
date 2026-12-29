import { existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { GET as llmsText } from "@/app/llms.txt/route";
import { homeQuestions } from "@/features/marketing/questions";
import { SHARE_IMAGE, marketingMetadata, marketingStructuredData } from "@/features/marketing/seo";
import { homePage, marketingPages, searchFacts, type MarketingPath } from "@/features/marketing/site-nav";

const paths: MarketingPath[] = [homePage.href, ...marketingPages.map((page) => page.href)];
const appUrl = "https://kalendr.example";

describe("what search engines read about the marketing pages", () => {
  it("gives every page its own title and description, short enough to show whole", () => {
    const facts = paths.map(searchFacts);
    expect(new Set(facts.map((fact) => fact.title)).size).toBe(paths.length);
    expect(new Set(facts.map((fact) => fact.description)).size).toBe(paths.length);
    for (const fact of facts) {
      expect(fact.title).toContain("Khanect Kalendr");
      expect(fact.title.length).toBeLessThanOrEqual(70);
      expect(fact.description.length).toBeLessThanOrEqual(160);
    }
  });

  it("gives every page its own address and a link preview with a picture that exists", () => {
    for (const page of paths) {
      const metadata = marketingMetadata(page);
      expect(metadata.alternates?.canonical).toBe(page);
      expect(metadata.robots).toMatchObject({ index: true });
      expect(JSON.stringify(metadata.openGraph)).toContain(SHARE_IMAGE);
    }
    expect(existsSync(path.join(process.cwd(), "public", SHARE_IMAGE))).toBe(true);
  });

  it("repeats the home page's questions, and claims no price, rating or review", () => {
    const markup = JSON.stringify(marketingStructuredData("/", appUrl));
    for (const [question, answer] of homeQuestions) {
      expect(markup).toContain(JSON.stringify(question));
      expect(markup).toContain(JSON.stringify(answer));
    }
    expect(markup).not.toMatch(/"(offers|price|aggregateRating|review)"/);
  });

  it("places the other pages under the home page", () => {
    const markup = JSON.stringify(marketingStructuredData("/clinics", appUrl));
    expect(markup).toContain("BreadcrumbList");
    expect(markup).toContain(`${appUrl}/clinics`);
    expect(markup).not.toContain("FAQPage");
  });

  it("lists every public page for AI assistants", async () => {
    const response = llmsText();
    expect(response.headers.get("content-type")).toContain("text/plain");
    const text = await response.text();
    for (const page of marketingPages) expect(text).toContain(`${page.href}): ${page.summary}`);
    expect(text).toContain("/developers");
    for (const [question] of homeQuestions) expect(text).toContain(question);
  });
});
