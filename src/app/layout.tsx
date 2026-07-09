import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Vinyl Night",
  description: "Listening parties with a live, auto-recognized tracklist.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-wax text-cream">
        <header className="border-b border-seam/60">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <span aria-hidden className="inline-block h-5 w-5 rounded-full border-2 border-amber bg-groove shadow-[inset_0_0_0_3px_var(--color-wax)]" />
              Vinyl Night
            </Link>
            <nav className="text-sm text-fade">
              <Link href="/host" className="rounded-md border border-seam px-3 py-1.5 hover:border-amber hover:text-amber transition-colors">
                Host an event
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-seam/60 py-6 text-center text-xs text-fade">
          Vinyl Night — bring records, leave with the tracklist.
        </footer>
      </body>
    </html>
  );
}
