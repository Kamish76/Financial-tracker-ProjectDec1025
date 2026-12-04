import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const getUserMock = vi.fn();

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getUser: getUserMock,
    },
  })),
}));

import { buildPageMetadata, OG_IMAGE_PATH, SITE_NAME, SITE_URL } from "../src/lib/seo";
import { updateSession } from "../src/lib/middleware";
import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap";

describe("SEO metadata & routes", () => {
  it("builds per-route canonical and complete OG/Twitter cards without root robots", () => {
    const meta = buildPageMetadata({
      title: "Privacy Policy",
      description: "Privacy details.",
      path: "/privacy",
    });

    expect(meta.title).toBe("Privacy Policy");
    expect(meta.alternates?.canonical).toBe(`${SITE_URL}/privacy`);
    expect(meta.robots).toBeUndefined();
    expect(meta.openGraph?.siteName).toBe(SITE_NAME);
    expect(meta.openGraph?.url).toBe(`${SITE_URL}/privacy`);
    expect(meta.openGraph?.images).toEqual([
      {
        url: OG_IMAGE_PATH,
        width: 1200,
        height: 630,
        alt: `Privacy Policy | ${SITE_NAME}`,
      },
    ]);
    expect(meta.twitter?.images).toEqual([OG_IMAGE_PATH]);
  });

  it("emits noindex only when noIndex is requested", () => {
    const meta = buildPageMetadata({
      title: "Private",
      path: "/auth",
      noIndex: true,
    });
    expect(meta.robots).toEqual({ index: false, follow: false });
  });

  it("exposes public routes in sitemap and blocks private routes in robots", () => {
    const entries = sitemap().map((e) => e.url);
    expect(entries).toEqual([`${SITE_URL}/`, `${SITE_URL}/privacy`, `${SITE_URL}/terms`]);

    const robotsConfig = robots();
    expect(robotsConfig.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
    const rules = Array.isArray(robotsConfig.rules)
      ? robotsConfig.rules[0]
      : robotsConfig.rules;
    expect(rules.disallow).toContain("/organizations");
    expect(rules.disallow).toContain("/auth");
    expect(rules.disallow).toContain("/api");
  });
});

describe("updateSession SEO & verification bypass", () => {
  beforeEach(() => {
    getUserMock.mockReset();
    getUserMock.mockResolvedValue({ data: { user: null }, error: null });
  });

  it.each([
    "/",
    "/auth/reset-password",
    "/privacy",
    "/terms",
    "/google6ea4dd9211964129.html",
    "/robots.txt",
    "/sitemap.xml",
    "/manifest.webmanifest",
    "/opengraph-image",
    "/twitter-image",
  ])("passes %s through without calling Supabase auth or redirecting", async (path) => {
    const req = new NextRequest(`${SITE_URL}${path}`);
    const res = await updateSession(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
    expect(getUserMock).not.toHaveBeenCalled();
  });

  it("redirects arbitrary .html paths to /auth via normal unauthenticated flow", async () => {
    const req = new NextRequest(`${SITE_URL}/secret-export.html`);
    const res = await updateSession(req);
    expect(res.status).toBe(307);
    const location = res.headers.get("location") ?? "";
    expect(location).toContain("/auth");
    expect(location).not.toContain("session_error");
    expect(getUserMock).toHaveBeenCalledTimes(1);
  });
});
