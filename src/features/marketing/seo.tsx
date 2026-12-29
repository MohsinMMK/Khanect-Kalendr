import type { Metadata } from "next";
import type { ReactNode } from "react";

import { homeQuestions } from "@/features/marketing/questions";
import { homePage, marketingPages, searchFacts, type MarketingPath } from "@/features/marketing/site-nav";
import { canonicalUrl } from "@/lib/seo";
import { jsonLdScript } from "@/lib/structured-data";
import { publicAppUrl } from "@/server/env";
import { pageMetadata } from "@/server/page-seo";

/** The link preview picture of every page that is about Khanect Kalendr itself (public/kalendr-share.png, 1200 by 630). */
export const SHARE_IMAGE = "/kalendr-share.png";

/** A marketing page's tags: title, description, its own address, and the link preview. */
export function marketingMetadata(path: MarketingPath): Metadata {
  return pageMetadata({ ...searchFacts(path), canonical: path, indexable: true, siteName: "Khanect Kalendr", image: SHARE_IMAGE });
}

/**
 * The schema.org facts of a marketing page. They only repeat what the page shows: no price, rating or review.
 * The home page describes the product, its maker and its questions; the others say where they sit under it.
 */
export function marketingStructuredData(path: MarketingPath, appUrl: string): Record<string, unknown> {
  const home = canonicalUrl({ appUrl, path: "/" });
  const url = canonicalUrl({ appUrl, path });
  const facts = searchFacts(path);
  const maker = { "@id": "https://khanect.com/#organization" };
  const page = {
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: facts.title,
    description: facts.description,
    inLanguage: "en",
    isPartOf: { "@id": `${home}#website` },
    about: { "@id": `${home}#software` },
  };
  if (path !== "/") {
    const label = marketingPages.find((candidate) => candidate.href === path)?.label ?? facts.title;
    return {
      "@context": "https://schema.org",
      "@graph": [
        page,
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Khanect Kalendr", item: home },
            { "@type": "ListItem", position: 2, name: label, item: url },
          ],
        },
      ],
    };
  }
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", ...maker, name: "Khanect AI", url: "https://khanect.com/" },
      { "@type": "WebSite", "@id": `${home}#website`, name: "Khanect Kalendr", alternateName: "Kalendr", url: home, inLanguage: "en", publisher: maker },
      page,
      {
        "@type": "SoftwareApplication",
        "@id": `${home}#software`,
        name: "Khanect Kalendr",
        url: home,
        description: homePage.description,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Any modern web browser",
        featureList: marketingPages.map((candidate) => candidate.summary),
        image: canonicalUrl({ appUrl, path: SHARE_IMAGE }),
        publisher: maker,
        sameAs: "https://khanect.com/kalendr",
      },
      {
        "@type": "FAQPage",
        "@id": `${home}#questions`,
        mainEntity: homeQuestions.map(([question, answer]) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })),
      },
    ],
  };
}

export function MarketingStructuredData({ path }: { path: MarketingPath }): ReactNode {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(marketingStructuredData(path, publicAppUrl())) }} />;
}
