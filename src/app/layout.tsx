import type { Metadata } from "next";
import { BottomNav } from "@/components/BottomNav";
import { Header } from "@/components/Header";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  ),
  title: "EcoScan",
  description: "EcoScan mobile-first web application",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-green-50/40 text-green-950">
        <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-white md:max-w-4xl md:border-x md:border-green-100 md:shadow-xs">
          <Header />
          <main className="flex flex-1 flex-col pb-20 md:px-4 md:pb-8">
            {children}
          </main>
          <BottomNav />
        </div>
      </body>
    </html>
  );
}
