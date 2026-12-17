import type { ReactNode } from "react";
import { cn } from "../../lib/ui";

export function SettingsRow({
  label,
  htmlFor,
  description,
  children,
  inline = false,
}: {
  label: string;
  htmlFor?: string;
  description?: string;
  children: ReactNode;
  inline?: boolean;
}) {
  const Label = htmlFor ? "label" : "div";
  return (
    <div className={cn(
      "settings-row flex min-h-14 gap-x-5 gap-y-2 py-2",
      inline ? "items-center justify-between" : "flex-col md:flex-row md:items-center md:justify-between",
    )}>
      <div className="min-w-0 flex-1">
        <Label htmlFor={htmlFor} className="text-sm font-medium text-text">{label}</Label>
        {description && <p className="mt-1 text-xs leading-5 text-muted">{description}</p>}
      </div>
      <div className={cn(
        "flex min-w-0 items-center gap-2",
        inline ? "shrink-0 justify-end" : "w-full md:w-auto md:max-w-[56%] md:justify-end",
      )}>
        {children}
      </div>
    </div>
  );
}
