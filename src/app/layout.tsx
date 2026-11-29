import type { Metadata, Viewport } from "next";
import { Fraunces, Outfit } from "next/font/google";
import { Suspense } from "react";
import { RegisterServiceWorker } from "@/components/register-sw";
import { ConvexAuthNextjsServerProvider } from "@/lib/convexAuth";
import { siteOrigin } from "@/lib/site";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin", "latin-ext"],
  variable: "--font-outfit",
});

const fraunces = Fraunces({
  subsets: ["latin", "latin-ext"],
  variable: "--font-fraunces",
});

const description = "Kwartalne testy sprawności. Postęp grupy, pomiar po pomiarze.";

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: {
    default: "Forma — cztery kwartały",
    template: "%s · Forma",
  },
  description,
  applicationName: "Forma",
  appleWebApp: {
    capable: true,
    title: "Forma",
    statusBarStyle: "default",
  },
  other: {
    "apple-mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  themeColor: "#f3efe6",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pl" className={`${outfit.variable} ${fraunces.variable} h-full antialiased`}>
      <body className="min-h-full">
        <RegisterServiceWorker />
        <Suspense fallback={<div className="min-h-screen bg-paper" />}>
          <ConvexAuthNextjsServerProvider>{children}</ConvexAuthNextjsServerProvider>
        </Suspense>
      </body>
    </html>
  );
}
