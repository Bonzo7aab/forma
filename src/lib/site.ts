import type { Metadata } from "next";

const PRODUCTION_ORIGIN = "https://forma-cali.vercel.app";

export function appVersion() {
  return process.env.VERCEL_DEPLOYMENT_ID?.trim() || "dev";
}

export function siteOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;

  const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (productionHost) return `https://${productionHost}`;

  if (process.env.NODE_ENV === "development") return "http://localhost:3000";

  return PRODUCTION_ORIGIN;
}

export function publicOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (configured && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured)) return configured;
  return PRODUCTION_ORIGIN;
}

export function pageMetadata(path: `/${string}` | "/", title?: string): Metadata {
  return {
    ...(title ? { title } : {}),
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      locale: "pl_PL",
      siteName: "Forma",
      url: path,
    },
  };
}
