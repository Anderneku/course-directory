import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { TelegramAccessGate } from "@/components/telegram/telegram-access-gate";
import Script from "next/script";

const inter = Inter({subsets:['latin'],variable:'--font-sans'});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CS Course Directory",
  description: "Connect with your computer science course mates.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("h-full", "antialiased", geistSans.variable, geistMono.variable, "font-sans", inter.variable)}
    >
      <body className="flex h-dvh flex-col overflow-hidden">
        <Script
          src="https://telegram.org/js/telegram-web-app.js"
          strategy="beforeInteractive"
        />
        <Suspense
          fallback={
            <main className="flex min-h-0 flex-1 items-center justify-center bg-background text-sm text-muted-foreground">
              Verifying your Telegram account...
            </main>
          }
        >
          <TelegramAccessGate>{children}</TelegramAccessGate>
        </Suspense>
      </body>
    </html>
  );
}
