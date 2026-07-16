import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gametime Checkout Continuity",
  description: "Checkout-continuity prototype: resume a purchase across devices.",
};

// No custom webfont import: the AI usage log records the network-dependent build failure this avoids.
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
