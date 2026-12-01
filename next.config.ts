import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  async redirects() {
    return [
      {
        source: "/:path((?!api(?:/|$)).*)",
        has: [{ type: "host", value: "org-finance.vercel.app" }],
        destination: "https://orgfinance.studio402.de/:path",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
