import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { Providers } from "./providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Display face. Editorial and high-contrast — used only for product names and
// section headings, never for UI chrome.
const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "Fitting Room",
  description: "See how it looks on you before you buy it.",
};

// Without this, Android Chrome renders at a 980px virtual width and scales
// down — every mobile layout would look right in an emulator and wrong on the
// phone that runs the demo.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // The live stage is a fixed camera view; a double-tap zoom mid-demo is worse
  // than locking it.
  maximumScale: 1,
  themeColor: "#0e0d10",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`dark ${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
