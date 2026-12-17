import { useTranslation } from "react-i18next";

export function SettingsSaveBar({ dirty, busy, saved, failed, onDiscard, onRetry }: {
  dirty: boolean;
  busy: boolean;
  saved?: boolean;
  failed?: boolean;
  onDiscard: () => void;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  const status = busy ? "common.saving" : failed ? "settings.consistency.saveFailed" : dirty ? "settings.redesign.unsaved" : saved ? "settings.redesign.saved" : null;
  return (
    <div className={status ? "mt-3 flex flex-wrap items-center justify-between gap-2 text-xs" : undefined}>
      <p role="status" className={failed ? "text-error-text" : "text-muted"}>{status && t(status)}</p>
      {dirty && !busy && <div className="ml-auto flex flex-wrap gap-2">
        <button type="button" onClick={onDiscard} className="settings-control rounded-input px-3 text-sm text-muted hover:bg-surface-hover">{t("common.discard")}</button>
        {failed && onRetry && <button type="button" onClick={onRetry} className="settings-control rounded-input px-3 text-sm text-link hover:bg-surface-hover">{t("common.retry")}</button>}
      </div>}
    </div>
  );
}
