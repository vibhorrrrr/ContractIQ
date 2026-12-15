import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import { Logo } from "@/components/logo";

const sans = Geist({ subsets: ["latin"], variable: "--font-sans" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });
const serif = Source_Serif_4({ subsets: ["latin"], variable: "--font-serif" });

export const metadata: Metadata = {
  title: { default: "ContractIQ · Contract risk review in your browser", template: "%s · ContractIQ" },
  description: "Find the clauses that hurt you. ContractIQ flags risky terms with verbatim evidence and negotiation language, entirely in your browser.",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} ${serif.variable}`}>
      <body>
        <header className="nav">
          <div className="wrap">
            <Link href="/" className="brand"><Logo /> ContractIQ</Link>
            <nav aria-label="Primary">
              <Link href="/review">Review</Link>
              <Link href="/method">How it works</Link>
              <a href="https://github.com/vibhorrrrr/ContractIQ" target="_blank" rel="noreferrer">GitHub</a>
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer className="foot">
          <div className="wrap">
            <span>ContractIQ is decision support, not legal advice. Have a lawyer review anything you sign.</span>
            <span>Documents are processed in your browser and never stored.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
