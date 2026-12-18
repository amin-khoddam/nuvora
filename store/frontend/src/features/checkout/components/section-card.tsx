import type { ReactNode } from "react";
import { Surface } from "@/components/ui/surface";
import { shimmerClass } from "@/lib/shimmer";
import { cn } from "@/lib/utils";

interface SectionCardProps {
  title: string;
  description?: string;
  /** The whole card is veiled while what it shows is being checked. */
  loading?: boolean;
  children: ReactNode;
}

export function SectionCard({ title, description, loading = false, children }: SectionCardProps) {
  return (
    <Surface padding="lg" className={cn("flex flex-col gap-4", loading && shimmerClass)}>
      <div>
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </Surface>
  );
}