import Link from "next/link";
import type { ComponentProps } from "react";
import { StatCard } from "@/components/ui";

/** A StatCard that links to a filtered task list. */
export function StatLink({ href, ...card }: { href: string } & ComponentProps<typeof StatCard>) {
  return (
    <Link href={href} className="block rounded-xl transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-accent">
      <StatCard {...card} />
    </Link>
  );
}
