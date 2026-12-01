import Link from "next/link";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Terms of Service",
  description:
    "Terms of Service governing the use of OrgFinance web platform and the OrgWallet companion mobile application.",
  path: "/terms",
});

const sections = [
  {
    title: "1. Acceptance of Terms",
    body: "By accessing or using OrgFinance (https://orgfinance.studio402.de) or the OrgWallet companion mobile application, you agree to be bound by these Terms of Service and our Privacy Policy. If you do not agree, do not use the service.",
  },
  {
    title: "2. Service Description",
    body: "OrgFinance provides multi-tenant organization financial tracking, member contribution and reimbursement logs, and Personal Wallet tracking across web and offline-capable mobile devices. OrgFinance is a record-keeping and budgeting tool only; it does not move real funds, provide banking services, or offer legal, tax, or financial advice.",
  },
  {
    title: "3. Accounts & Organizations",
    body: "You are responsible for maintaining the security of your login credentials (including Google OAuth and email/password sessions) and for all activity under your account. Organization owners and administrators are solely responsible for managing member roles, invite codes, and access permissions within their workspaces.",
  },
  {
    title: "4. User Data & Accuracy",
    body: "You retain ownership of all financial records, categories, and organization data you enter into OrgFinance. You are solely responsible for the accuracy and legality of the data you record. Offline mobile edits synchronize with our cloud database (Supabase) when connectivity is restored according to your chosen sync settings.",
  },
  {
    title: "5. Acceptable Use",
    body: "You agree not to misuse the service, attempt unauthorized access to other users' organizations or data, bypass security or rate-limit controls, automate abusive traffic, or use OrgFinance for unlawful activity.",
  },
  {
    title: "6. Account Deletion & Data Retention",
    body: "You may request permanent deletion of your account at any time via the OrgWallet app or at /delete-account. Deletion requests include a 30-day grace period during which you may cancel the request before permanent removal.",
  },
  {
    title: "7. Availability & Limitation of Liability",
    body: "OrgFinance is provided on an \"as is\" and \"as available\" basis without warranties of any kind. To the maximum extent permitted by law, Studio 402 and the maintainers of OrgFinance are not liable for any indirect, incidental, or consequential damages, data loss, or financial discrepancies arising from your use of the service.",
  },
  {
    title: "8. Changes & Contact",
    body: "We may update these Terms from time to time; continued use after updates constitutes acceptance. For questions about these Terms, contact studio402.co@gmail.com.",
  },
];

export default function TermsPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="space-y-4 border-b border-border/70 pb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Legal
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Terms of Service
          </h1>
          <p className="text-sm text-muted-foreground">
            Effective Date: December 1, 2026 · Applies to OrgFinance Web &amp; OrgWallet Mobile
          </p>
        </div>

        <div className="mt-10 space-y-6">
          {sections.map((section) => (
            <section
              key={section.title}
              className="rounded-2xl border border-border/70 bg-card/40 p-6 sm:p-8 space-y-3 shadow-sm"
            >
              <h2 className="text-lg font-semibold text-foreground">
                {section.title}
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {section.body}
              </p>
            </section>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
          <Link href="/privacy" className="text-accent hover:underline">
            Read Privacy Policy
          </Link>
          <span aria-hidden>·</span>
          <Link href="/delete-account" className="text-accent hover:underline">
            Account Deletion
          </Link>
          <span aria-hidden>·</span>
          <a href="mailto:studio402.co@gmail.com" className="text-accent hover:underline">
            studio402.co@gmail.com
          </a>
        </div>
      </main>
      <Footer />
    </>
  );
}
