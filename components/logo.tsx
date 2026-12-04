import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden>
      <defs>
        <linearGradient id="nx-g" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fff" /><stop offset="1" stopColor="#8d8d95" />
        </linearGradient>
      </defs>
      <rect x=".5" y=".5" width="31" height="31" rx="8.5" fill="#0c0c0f" stroke="rgba(255,255,255,.16)" />
      <path d="M9.5 23V9.5L22.5 23V9.5" stroke="url(#nx-g)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="22.5" cy="9.5" r="1.7" fill="#fff" />
    </svg>
  );
}

export function Logo({ href = "/", className, size = "md" }: { href?: string; className?: string; size?: "sm" | "md" }) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2.5", className)} aria-label="NEXORA home">
      <LogoMark className={cn("transition-transform duration-500 group-hover:rotate-[8deg]", size === "sm" ? "h-6 w-6" : "h-7 w-7")} />
      <span className={cn("font-medium tracking-[0.2em] text-fg", size === "sm" ? "text-[13px]" : "text-sm")}>NEXORA</span>
    </Link>
  );
}
