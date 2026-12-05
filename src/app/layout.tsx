import type { Metadata } from "next";
import "../app/globals.css";

export const metadata: Metadata = {
  title: "ZAMEENZONE — Pakistan Real Estate Marketplace",
  description: "Buy, sell, rent, verify and analyze properties across Pakistan.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
