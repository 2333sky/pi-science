import { Section } from "./Section";
import { SettingsRow } from "./SettingsRow";
import { useSettingsDraftStatus } from "./SettingsDraftStatus";
import { useEffect, useState } from "react";
import { SettingsToggle } from "./SettingsToggle";
import { SettingsSaveBar } from "./SettingsSaveBar";
import { useTranslation } from "react-i18next";
import type { SettingsConfig } from "../../lib/settings";
import { contextPolicy } from "./agent/context-policy";
import { useSettingsAutosave } from "./useSettingsAutosave";

export function ContextManagementSection({ config, saving, onSave }: { config: SettingsConfig; saving: boolean; onSave: (enabled: boolean, threshold: number) => Promise<void> }) {
  const { t } = useTranslation();
  const [enabled, setEnabled] = useState(config.compaction_enabled !== false);
  const [threshold, setThreshold] = useState(config.compaction_threshold_percent ?? 85);
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setEnabled(config.compaction_enabled !== false);
    setThreshold(config.compaction_threshold_percent ?? 85);
  }, [config.compaction_enabled, config.compaction_threshold_percent]);
  const dirty = enabled !== (config.compaction_enabled !== false) || threshold !== (config.compaction_threshold_percent ?? 85);
  useSettingsDraftStatus("agent:context", dirty);
  const policy = contextPolicy(config, threshold);
  const submit = async () => {
    setSaved(false);
    setFailed(false);
    try { await onSave(enabled, threshold); setSaved(true); }
    catch { setFailed(true); }
  };
  useSettingsAutosave(dirty && !saving && !failed && !saved ? `${enabled}:${threshold}` : null, submit, 300);
  return (
    <Section title={t("settings.context.title")} variant="list">
      <SettingsRow label={t("settings.context.autoCompact")} inline>
        <SettingsToggle label={t("settings.context.autoCompact")} checked={enabled} disabled={saving} onChange={(next) => { setEnabled(next); setSaved(false); setFailed(false); }} />
      </SettingsRow>
      {enabled && <div className="border-t border-faint pt-3">
        <SettingsRow label={t("settings.context.threshold")} htmlFor="compaction-threshold">
          <div className="settings-row-field flex items-center gap-3">
            <input id="compaction-threshold" type="range" min={50} max={95} step={1} value={threshold} disabled={saving} onChange={(event) => { setThreshold(Number(event.target.value)); setSaved(false); setFailed(false); }} aria-describedby="compaction-preview" className="settings-control min-w-0 flex-1 cursor-pointer accent-accent disabled:cursor-not-allowed disabled:opacity-50" />
            <output htmlFor="compaction-threshold" className="w-10 text-right text-sm font-semibold tabular-nums text-link">{threshold}%</output>
          </div>
        </SettingsRow>
        <div id="compaction-preview">
          {policy ? <>
            <div aria-hidden="true" className="mt-1 flex h-2 gap-0.5 overflow-hidden rounded-full bg-surface-inset p-0.5">
              <span className="rounded-l-full bg-accent transition-[width] duration-fast ease-standard" style={{ width: `${threshold}%` }} />
              <span className="flex-1 rounded-r-full bg-accent/25" />
            </div>
            <dl className="mt-3.5 grid gap-3 sm:grid-cols-2">
              <div><dt className="text-ui-caption text-muted">{t("settings.redesign.compactionPoint")}</dt><dd className="mt-1 text-ui-body font-semibold tabular-nums text-text">{enabled ? t("settings.redesign.tokens", { count: policy.compactionPointTokens }) : "—"}</dd></div>
              <div><dt className="text-ui-caption text-muted">{t("settings.redesign.reservedContext")}</dt><dd className="mt-1 text-ui-body font-semibold tabular-nums text-text">{enabled ? t("settings.redesign.tokens", { count: policy.compaction.reserveTokens }) : "—"}</dd></div>
            </dl>
          </> : <p className="mt-2 text-ui-caption text-muted">{t("settings.agent.unknownContext")}</p>}
        </div>
      </div>}
      <SettingsSaveBar dirty={dirty && !saved} busy={saving} failed={failed} onDiscard={() => { setEnabled(config.compaction_enabled !== false); setThreshold(config.compaction_threshold_percent ?? 85); setFailed(false); }} onRetry={() => void submit()} />
    </Section>
  );
}
