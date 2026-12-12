"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const HEADER_NAV_ITEMS = [
  { label: "Scan", href: "/" },
  { label: "Map", href: "/map" },
  { label: "Rewards", href: "/rewards" },
  { label: "Profile", href: "/profile" },
] as const;

export function Header() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-green-100 bg-white/95 px-5 backdrop-blur">
      <Link href="/" className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-600 text-white shadow-sm"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-5 w-5"
          >
            <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
            <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
          </svg>
        </span>
        <span className="text-xl font-bold tracking-tight text-green-900">
          EcoScan
        </span>
      </Link>

      {/* Desktop / Laptop navigation */}
      <nav aria-label="Desktop navigation" className="hidden md:flex md:gap-2">
        {HEADER_NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`inline-flex min-h-[44px] items-center rounded-xl px-4 text-sm font-semibold transition-colors ${
                isActive
                  ? "bg-green-100 text-green-900"
                  : "text-green-900 hover:bg-green-50"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
