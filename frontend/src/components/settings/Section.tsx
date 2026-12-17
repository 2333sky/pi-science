import type { ReactNode } from "react";
import { cn } from "../../lib/ui";

export function Section({
  title,
  actions,
  variant = "plain",
  children,
}: {
  title?: string;
  actions?: ReactNode;
  variant?: "plain" | "list" | "card";
  children: ReactNode;
}) {
  const card = variant === "card";
  return (
    <section className={cn(card && "settings-studio-card overflow-hidden rounded-card")}>
      {(title || actions) && (
        <header className={cn(
          "flex flex-wrap items-center justify-between gap-x-4 gap-y-2",
          card ? "border-b border-faint px-5 py-3.5" : "mb-2",
        )}>
          {title && <h2 className={card ? "text-ui-body font-semibold tracking-[-0.015em] text-text" : "settings-section-heading"}>{title}</h2>}
          {actions}
        </header>
      )}
      <div className={cn(card && "px-5 py-4", variant === "list" && "settings-section-list")}>
        {children}
      </div>
    </section>
  );
}
