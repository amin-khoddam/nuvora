import type { ReactNode } from "react";
import { Surface } from "@/components/ui/surface";

interface AuthCardProps {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthCard({ title, description, children, footer }: AuthCardProps) {
  return (
    <div className="container-page flex justify-center py-10 sm:py-16">
      <Surface variant="strong" padding="lg" className="w-full max-w-md">
        <h1 className="font-display text-2xl font-bold text-balance">{title}</h1>
        {description ? <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
        <div className="mt-6 flex flex-col gap-5">{children}</div>
        {footer ? (
          <div className="mt-6 border-t border-border/70 pt-5 text-center text-sm text-muted-foreground">{footer}</div>
        ) : null}
      </Surface>
    </div>
  );
}