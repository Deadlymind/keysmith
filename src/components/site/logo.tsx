import Link from "next/link";
import { cn } from "@/lib/utils";

/** A brass key on a dark steel plate. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7 shrink-0", className)}>
      <rect width="32" height="32" rx="8" fill="#1b2130" />
      <g fill="none" stroke="#f2bd3c" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="11.5" cy="11.5" r="4.6" />
        <path d="m14.9 14.9 9.6 9.6M19.6 19.6l3.1-3.1M23.3 23.3l2.2-2.2" />
      </g>
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link translate="no" href="/" className={cn("flex items-center gap-2 font-heading text-[17px] font-bold tracking-tight", className)}>
      <LogoMark />
      <span>
        Key<span className="text-brand-ink">smith</span>
      </span>
    </Link>
  );
}
