import type { Metadata } from "next";
import {
  buildSocialMetadata,
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  SITE_NAME,
  SITE_URL,
} from "@/lib/seo";
import "./globals.css";

// Omit `alternates.canonical` and `robots` in root layout so subpages don't canonicalize to `/`
// and 404 responses don't emit conflicting `<meta name="robots">` tags.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  title: {
    default: DEFAULT_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: DEFAULT_DESCRIPTION,
  keywords: [
    "organization finance tracker",
    "multi-tenant accounting",
    "club treasury tracker",
    "member reimbursements",
    "personal wallet tracker",
    "expense tracker",
    "OrgFinance",
  ],
  authors: [{ name: "Studio 402", url: "https://studio402.de" }],
  creator: "Studio 402",
  ...buildSocialMetadata(DEFAULT_TITLE, DEFAULT_DESCRIPTION, SITE_URL),
};

const initialThemeScript = `(() => {
  try {
    const key = 'orgfinance-theme';
    const stored = localStorage.getItem(key);
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = stored === 'light' || stored === 'dark' ? stored : prefersDark ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {
    document.documentElement.dataset.theme = 'light';
    document.documentElement.classList.remove('dark');
  }
})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      style={
        {
          "--font-geist-sans":
            '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
          "--font-geist-mono":
            'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        } as React.CSSProperties
      }
    >
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: initialThemeScript }}
          suppressHydrationWarning
        />
      </head>
      <body className="antialiased bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}
