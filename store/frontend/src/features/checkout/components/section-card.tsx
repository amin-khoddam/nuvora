import type { ReactNode } from "react";
import { Surface } from "@/components/ui/surface";

export function SectionCard({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Surface padding="lg" className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </Surface>
  );
}