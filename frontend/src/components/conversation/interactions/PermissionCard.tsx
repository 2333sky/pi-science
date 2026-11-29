import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PendingInteraction } from "../../../lib/agent-runtime";

interface PermissionCardProps {
  interaction: PendingInteraction;
  submitting: boolean;
  selectedOption: string | null;
  selectedConfirmation: boolean | null;
  selectedAlwaysAllow: boolean;
  onRespond: (response: { value?: string; confirmed?: boolean; cancelled?: boolean; alwaysAllow?: boolean }) => void;
}

export function PermissionCard({ interaction, submitting, selectedOption, selectedConfirmation, selectedAlwaysAllow, onRespond }: PermissionCardProps) {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    rootRef.current?.focus();
  }, [interaction.requestId]);
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    // Enter on the focused dialog approves only once. Native button keyboard
    // activation owns Enter after focus moves to a button.
    if (interaction.method !== "confirm" || event.key !== "Enter" || event.repeat
      || event.nativeEvent.isComposing || submitting || event.target !== event.currentTarget) return;
    event.preventDefault();
    onRespond({ confirmed: true });
  };
  const presentation = interaction.presentation;
  const title = presentation
    ? t(presentation.titleKey, { ...(presentation.titleParams ?? {}), defaultValue: interaction.operation || interaction.title })
    : interaction.operation || interaction.title;
  const message = presentation?.messageKey
    ? t(presentation.messageKey, { ...(presentation.messageParams ?? {}), defaultValue: interaction.message })
    : interaction.message;
  const options = (interaction.options || []).map((option) => {
    const value = typeof option === "string" ? option : option.value || option.label || "";
    const fallback = typeof option === "string" ? option : option.label || option.value || t("interaction.option");
    const labelKey = presentation?.optionLabelKeys?.[value];
    return { label: labelKey ? t(labelKey, { defaultValue: fallback }) : fallback, value };
  });
  return <div ref={rootRef} tabIndex={-1} onKeyDown={onKeyDown} className="ui-card rounded-large border-accent-border bg-surface-raised p-5 shadow-card outline-none" role="alertdialog" aria-labelledby={`permission-${interaction.requestId}`}>
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-input bg-accent-soft text-accent"><ShieldCheck size={16} aria-hidden /></span>
      <div className="min-w-0 flex-1">
        <div id={`permission-${interaction.requestId}`} className="text-ui-caption font-semibold text-accent">{t("interaction.approvalRequired")}</div>
        <div className="mt-1 text-ui-body font-semibold text-text">{title}</div>
        {message && <div className="mt-1 text-ui-label leading-relaxed text-muted">{message}</div>}
        {(interaction.scope || interaction.effect) && <dl className="mt-3 grid gap-1.5 text-ui-caption sm:grid-cols-[auto_1fr]">
          {interaction.scope && <><dt className="font-medium text-muted">{t("interaction.scope")}</dt><dd className="text-text">{interaction.scope}</dd></>}
          {interaction.effect && <><dt className="font-medium text-muted">{t("interaction.effect")}</dt><dd className="text-text">{interaction.effect}</dd></>}
        </dl>}
      </div>
    </div>
    {interaction.method === "select" && options.length > 0 ? <div className="mt-4 flex flex-wrap justify-end gap-2">
      {options.map((option) => <button type="button" key={`${option.label}-${option.value}`} disabled={submitting} onClick={() => onRespond({ value: option.value })} className="inline-flex h-nav items-center gap-1.5 rounded-input border border-border bg-surface-raised px-3 text-ui-caption text-text transition-colors hover:border-accent-border hover:bg-surface-hover disabled:opacity-50">
        {submitting && selectedOption === option.value && <Loader2 size={12} className="animate-spin" />}{option.label}
      </button>)}
    </div> : <div className="mt-4 flex justify-end gap-2">
      <button type="button" disabled={submitting} onClick={() => onRespond({ confirmed: false })} className="inline-flex h-nav items-center gap-1.5 rounded-input border border-border bg-surface-raised px-3 text-ui-caption text-text transition-colors hover:bg-surface-hover disabled:opacity-50">{submitting && selectedConfirmation === false && <Loader2 size={12} className="animate-spin" />}{t("interaction.deny")}</button>
      <button type="button" disabled={submitting} onClick={() => onRespond({ confirmed: true })} className="inline-flex h-nav items-center gap-1.5 rounded-input bg-accent-fill px-3.5 text-ui-caption font-medium text-accent-fg shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50">{submitting && selectedConfirmation === true && !selectedAlwaysAllow && <Loader2 size={12} className="animate-spin" />}{t("interaction.allowOnce")}</button>
      {interaction.mcpGrant && <button type="button" title={t("interaction.allowAlwaysScope")} disabled={submitting} onClick={() => onRespond({ confirmed: true, alwaysAllow: true })} className="inline-flex h-nav items-center gap-1.5 rounded-input border border-accent-border bg-accent-soft px-3 text-ui-caption font-medium text-accent transition-colors hover:bg-accent/15 disabled:opacity-50">{submitting && selectedAlwaysAllow && <Loader2 size={12} className="animate-spin" />}{t("interaction.allowAlways")}</button>}
    </div>}
  </div>;
}
