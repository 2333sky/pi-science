import { useEffect, useSyncExternalStore } from "react";
import { RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ProgressAppearance } from "@pi-science/contracts";
import { defaultProgressAppearance } from "@pi-science/contracts";
import { ProgressVisual } from "../progress/ProgressVisual";
import {
  getProgressSettings,
  hydrateProgressAppearance,
  seedProgressAppearance,
  subscribeProgressSettings,
  updateProgressAppearance,
  updateProgressPattern,
  updateProgressPreset,
} from "../progress/progress-settings-store";
import { normalizeProgressAppearance, patternsForSlot, type ProgressSlot } from "../progress/ProgressPatternCatalog";
import type { SettingsConfig } from "../../lib/settings";
import { Section } from "./Section";
import { SettingsRow } from "./SettingsRow";
import { SettingsSelectMenu } from "./SettingsSelectMenu";

// Only pattern sets a preset carries; speed and color are independent of the
// preset identity. The wired slots (thinking / currentActivity / waiting) stay
// observably distinct so each preset changes what the conversation shows.
const PRESET_PATTERNS: Record<Exclude<ProgressAppearance["preset"], "custom">, ProgressAppearance["patterns"]> = {
  quiet: { thinking: "aicss-auto", currentActivity: "aicss-auto", streamingAnswer: "text-decode", imageGeneration: "image-scan", waiting: "aicss-auto", completed: "static-check" },
  research: { thinking: "inline-orbit", currentActivity: "inline-ripple", streamingAnswer: "text-decode", imageGeneration: "image-scan", waiting: "inline-glyph", completed: "static-check" },
  science: { thinking: "inline-matrix", currentActivity: "inline-signal", streamingAnswer: "text-cascade", imageGeneration: "image-tiles", waiting: "inline-spark", completed: "static-check" },
};

// Only slots with a production consumer are configurable; a setting without
// an observable effect must not be offered (streamingAnswer/imageGeneration
// open up when their consumers ship).
const SLOTS: Array<{ id: ProgressSlot; labelKey: string; sampleKey: string }> = [
  { id: "thinking", labelKey: "settings.progress.slot.thinking", sampleKey: "conversation.activity.thinking" },
  { id: "currentActivity", labelKey: "settings.progress.slot.activity", sampleKey: "settings.progress.sample.activity" },
  { id: "waiting", labelKey: "settings.progress.slot.waiting", sampleKey: "conversation.activity.waitingInput" },
];

function configFrom(input: ProgressAppearance | undefined): ProgressAppearance {
  return normalizeProgressAppearance(input ? structuredClone(input) : structuredClone(defaultProgressAppearance));
}

export function ProgressTab({ config }: { config?: Pick<SettingsConfig, "progress_appearance"> } = {}) {
  const { t } = useTranslation();
  const { appearance: draft, saving, saveError, dirty } = useSyncExternalStore(subscribeProgressSettings, getProgressSettings, getProgressSettings);
  // Existing payloads may seed the shared controller. Otherwise hydrate from
  // its dedicated cheap endpoint without waiting for model configuration.
  useEffect(() => { if (config?.progress_appearance) seedProgressAppearance(config.progress_appearance); else void hydrateProgressAppearance(); }, [config?.progress_appearance]);

  const update = (patch: Partial<ProgressAppearance>) => updateProgressAppearance({ ...draft, ...patch });
  const updatePreset = (preset: ProgressAppearance["preset"]) => updateProgressPreset(preset, preset === "custom" ? undefined : structuredClone(PRESET_PATTERNS[preset]));
  const reset = () => updateProgressAppearance(configFrom(undefined));

  return (
    <div className="space-y-8">
      <Section
        title={t("settings.progress.title")}
        variant="list"
        actions={<button type="button" disabled={saving} onClick={reset} className="settings-control flex items-center gap-1.5 rounded-input border border-border px-3 text-xs font-medium text-text hover:bg-surface-hover disabled:opacity-50"><RotateCcw size={14} />{t("settings.progress.reset")}</button>}
      >
        <SettingsRow label={t("settings.progress.preset")}>
          <SettingsSelectMenu variant="settings" align="end" className="settings-row-field" ariaLabel={t("settings.progress.preset")} value={draft.preset} options={["quiet", "research", "science", "custom"].map((value) => ({ value, label: t(`settings.progress.preset.${value}`) }))} onSelect={(value) => updatePreset(value as ProgressAppearance["preset"])} />
        </SettingsRow>
        <SettingsRow label={t("settings.progress.motion")}>
          <SettingsSelectMenu variant="settings" align="end" className="settings-row-field" ariaLabel={t("settings.progress.motion")} value={draft.motion} options={["system", "full", "off"].map((value) => ({ value, label: t(`settings.progress.motion.${value}`) }))} onSelect={(value) => update({ motion: value as ProgressAppearance["motion"] })} />
        </SettingsRow>
        <SettingsRow label={t("settings.progress.color")}>
          <div className="settings-row-field flex items-center gap-2">
            <SettingsSelectMenu variant="settings" align="end" ariaLabel={t("settings.progress.color")} value={draft.colorMode} options={["semantic", "custom"].map((value) => ({ value, label: t(`settings.progress.color.${value}`) }))} onSelect={(value) => update({ colorMode: value as ProgressAppearance["colorMode"] })} />
            {draft.colorMode === "custom" && <input aria-label={t("settings.progress.customColor")} type="color" value={draft.customColor || "#325df5"} onChange={(event) => update({ customColor: event.target.value })} className="settings-control w-11 shrink-0 cursor-pointer rounded-input border border-border bg-transparent p-0.5" />}
          </div>
        </SettingsRow>
        {draft.motion !== "off" && <SettingsRow label={t("settings.progress.speed")} htmlFor="settings-progress-speed">
          <div className="settings-row-field flex items-center gap-3">
            <input id="settings-progress-speed" type="range" min="0.5" max="2" step="0.25" value={draft.speed} onChange={(event) => update({ speed: Number(event.target.value) })} className="settings-control min-w-0 flex-1 accent-accent" />
            <span className="w-10 text-right text-xs tabular-nums text-muted">{draft.speed}x</span>
          </div>
        </SettingsRow>}
      </Section>
      {draft.motion !== "off" && <Section title={t("settings.progress.patterns")} variant="list">
        {SLOTS.map((slot) => <SettingsRow key={slot.id} label={t(slot.labelKey)}>
          <div className="settings-row-field flex flex-wrap items-center gap-2">
            <div className="min-w-24 flex-1">
              <SettingsSelectMenu variant="settings" align="end" ariaLabel={t(slot.labelKey)} value={draft.patterns[slot.id]} options={patternsForSlot(slot.id).map((pattern) => ({ value: pattern.id, label: t(pattern.labelKey) }))} onSelect={(value) => updateProgressPattern(slot.id, value as ProgressAppearance["patterns"][ProgressSlot])} />
            </div>
            <span className="flex min-h-9 min-w-12 items-center justify-center rounded-input bg-accent-soft px-2 text-accent">
              <ProgressVisual slot={slot.id} config={draft} compact state="running" activityState={slot.id === "currentActivity" ? "research" : undefined} text={t(slot.sampleKey)} />
            </span>
          </div>
        </SettingsRow>)}
      </Section>}
      {dirty && <p role="status" className={saveError ? "text-xs text-error-text" : "text-xs text-muted"}>
        {t(saveError ? "settings.progress.saveError" : saving ? "common.saving" : "settings.redesign.unsaved")}
      </p>}
    </div>
  );
}
