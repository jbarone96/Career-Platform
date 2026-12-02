import Link from "next/link";
import { Mountain } from "lucide-react";

import { brand } from "@/config/brand";

interface LogoProps {
  collapsed?: boolean;
}

export function Logo({ collapsed = false }: LogoProps) {
  return (
    <Link
      href="/dashboard"
      className="flex items-center gap-3"
      aria-label={`${brand.name} dashboard`}
    >
      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand-accent">
        <Mountain className="size-6" strokeWidth={2} />
      </div>

      {!collapsed && (
        <div className="min-w-0">
          <span className="block text-sm font-bold tracking-tight text-foreground">
            {brand.name}
          </span>

          <span className="block text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
            Career Intelligence
          </span>
        </div>
      )}
    </Link>
  );
}