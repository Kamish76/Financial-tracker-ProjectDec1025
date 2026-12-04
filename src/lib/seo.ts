import type { Metadata } from "next";

export const SITE_URL = "https://orgfinance.studio402.de";
export const SITE_NAME = "OrgFinance";
export const DEFAULT_TITLE =
  "OrgFinance — Organization & Personal Wallet Finance Tracker";
export const DEFAULT_DESCRIPTION =
  "Track shared organization treasuries, member reimbursements, and personal wallet sub-accounts with receipt OCR import in one real-time ledger.";
export const OG_IMAGE_PATH = "/opengraph-image";

export function buildSocialMetadata(
  title: string,
  description: string,
  url: string
): Pick<Metadata, "openGraph" | "twitter"> {
  return {
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "en_US",
      url,
      title,
      description,
      images: [
        {
          url: OG_IMAGE_PATH,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [OG_IMAGE_PATH],
    },
  };
}

type BuildPageMetadataInput = {
  title?: string;
  description?: string;
  path: `/${string}`;
  noIndex?: boolean;
};

export function buildPageMetadata({
  title,
  description = DEFAULT_DESCRIPTION,
  path,
  noIndex = false,
}: BuildPageMetadataInput): Metadata {
  const fullTitle = title ? `${title} | ${SITE_NAME}` : DEFAULT_TITLE;
  const canonicalUrl = path === "/" ? `${SITE_URL}/` : `${SITE_URL}${path}`;

  return {
    title: title ? title : { absolute: DEFAULT_TITLE },
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    ...buildSocialMetadata(fullTitle, description, canonicalUrl),
    ...(noIndex ? { robots: { index: false, follow: false } } : {}),
  };
}
