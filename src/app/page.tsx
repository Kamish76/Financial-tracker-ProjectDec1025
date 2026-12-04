import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { Hero } from "@/components/hero";
import { Features } from "@/components/features";
import {
  buildPageMetadata,
  DEFAULT_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
} from "@/lib/seo";

export const metadata = buildPageMetadata({
  path: "/",
});

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description: DEFAULT_DESCRIPTION,
    },
    {
      "@type": "SoftwareApplication",
      name: SITE_NAME,
      applicationCategory: "FinanceApplication",
      operatingSystem: "Web",
      url: `${SITE_URL}/`,
      description: DEFAULT_DESCRIPTION,
      publisher: {
        "@type": "Organization",
        name: "Studio 402",
        url: "https://studio402.de",
      },
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
    },
    {
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "How is OrgFinance different from a standard expense tracker?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Standard trackers lump all spending together. OrgFinance separates expenses paid from an organization's cash on hand from out-of-pocket member contributions, so you always see accurate Cash on Hand, Net Profit, and exactly how much each member is owed.",
          },
        },
        {
          "@type": "Question",
          name: "Can I use OrgFinance just for my personal finances?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. Personal Wallet Mode gives you a dedicated single-user workspace with zero team clutter. It starts with a default Cash account, supports unlimited bank, savings, and e-wallet sub-accounts, and lets you transfer balances between them.",
          },
        },
        {
          "@type": "Question",
          name: "How does member reimbursement tracking work for clubs and teams?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "When a member pays for an organization expense out of pocket, record it under that member. OrgFinance automatically updates their reimbursement balance and deducts it when you log a refund, keeping the treasury transparent for everyone.",
          },
        },
        {
          "@type": "Question",
          name: "Can I import receipts or bulk bills instead of typing items one by one?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. Use Bulk Import to paste an itemized list or press Ctrl+V / Cmd+V to paste receipt screenshots directly from your clipboard. Built-in OCR extracts line items and applies your saved keyword category rules automatically.",
          },
        },
        {
          "@type": "Question",
          name: "Is OrgFinance free to use?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. You can create an account, set up organization workspaces with invite codes, and manage your Personal Wallet for free.",
          },
        },
      ],
    },
  ],
};

export default function Home() {
  return (
    <div className="relative min-h-screen flex flex-col bg-background text-foreground selection:bg-accent/20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      {/* Subtle ambient radial glow for depth in both light and dark modes */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 overflow-hidden"
      >
        <div className="mx-auto h-[32rem] max-w-6xl bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-accent/12 via-accent/4 to-transparent blur-3xl dark:from-accent/15 dark:via-accent/5" />
      </div>

      <Header />

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-16 space-y-20 sm:space-y-28">
        <Hero />
        <Features />
      </main>

      <Footer />
    </div>
  );
}

