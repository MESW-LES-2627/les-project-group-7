"use client";

/**
 * The links of the top bar for a logged-in person: My trips, Saved and History. The one of the page shown
 * is marked (#187), with the colour hover already uses in each theme and an underline, and aria-current
 * for screen readers. It runs in the browser because it reads the address.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/trips", label: "My trips" },
  { href: "/my-places", label: "Saved" },
  { href: "/visited", label: "History" },
] as const;

/** Whether the page shown is the one of a link, or a page under it ("/trips/abc" is My trips). */
export function isCurrentSection(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function HeaderLinks() {
  const pathname = usePathname() ?? "";

  return (
    <>
      {LINKS.map(({ href, label }) => {
        const current = isCurrentSection(pathname, href);

        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "whitespace-nowrap rounded py-1 text-sm font-medium hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 dark:hover:text-indigo-400",
              current
                ? "text-indigo-600 underline decoration-2 underline-offset-[6px] dark:text-indigo-400"
                : "text-slate-700"
            )}
          >
            {label}
          </Link>
        );
      })}
    </>
  );
}
