import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import { Suspense } from "react";
import { BootGate, BootSplash } from "@/components/boot-splash";
import { RegisterServiceWorker } from "@/components/register-sw";
import { TimerNavProvider } from "@/components/timer-nav";
import { bootDetectScript, bootSplashCss } from "@/lib/boot-splash";
import { ConvexAuthNextjsServerProvider } from "@/lib/convexAuth";
import { appVersion, siteOrigin } from "@/lib/site";
import { themeBootScript, themeColorDark, themeColorLight } from "@/lib/theme";
import "./globals.css";

const nunito = Nunito({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-nunito",
});

const description = "Kwartalne testy sprawności. Postęp grupy, pomiar po pomiarze.";

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: {
    default: "Forma",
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
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: themeColorLight },
    { media: "(prefers-color-scheme: dark)", color: themeColorDark },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pl" className={`${nunito.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <script dangerouslySetInnerHTML={{ __html: bootDetectScript }} />
        <style dangerouslySetInnerHTML={{ __html: bootSplashCss }} />
      </head>
      <body className="min-h-full">
        <BootSplash />
        <RegisterServiceWorker version={appVersion()} />
        <Suspense fallback={<div className="min-h-screen bg-paper" />}>
          <ConvexAuthNextjsServerProvider>
            <TimerNavProvider>
              <BootGate />
              {children}
            </TimerNavProvider>
          </ConvexAuthNextjsServerProvider>
        </Suspense>
      </body>
    </html>
  );
}
