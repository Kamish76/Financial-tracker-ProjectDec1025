import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { PrivacyPolicyContent } from "@/components/privacy-policy-content";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Privacy Policy",
  description:
    "Learn how OrgFinance protects your multi-tenant financial data, member balances, sub-account audit trails, and personal wallet privacy.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <>
      <Header />
      <PrivacyPolicyContent />
      <Footer />
    </>
  );
}
