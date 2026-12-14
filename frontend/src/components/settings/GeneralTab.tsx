import { Section } from "./Section";
import { SettingsRow } from "./SettingsRow";
import { useSyncExternalStore } from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import { shippedLocales } from "../../i18n/config";
import { cn, resolveSystemTheme, subscribeSystemTheme, useUiStore } from "../../lib/ui";
import { SettingsSelectMenu } from "./SettingsSelectMenu";
import { piScienceTheme } from "../../theme/pi-science.js";

const THEMES = [{ value: "system", icon: Monitor }, { value: "light", icon: Sun }, { value: "dark", icon: Moon }] as const;

function ThemePreviewThumb({ mode, resolvedSystem }: { mode: "system" | "light" | "dark"; resolvedSystem: string }) {
  if (mode === "system") {
    return (
      <div aria-hidden="true" data-theme={resolvedSystem} className="relative flex h-[76px] overflow-hidden rounded-small border border-border">
        {/* Left half: crisp light workbench */}
        <div data-astryx-theme={piScienceTheme.name} data-theme="light" className="flex w-1/2 overflow-hidden bg-bg">
          <div className="flex w-6 shrink-0 flex-col gap-1.5 border-r border-faint bg-sidebar p-1.5">
            <div className="h-2.5 w-2.5 rounded-[4px] bg-accent" />
            <div className="h-1 w-3 rounded-full bg-muted/35" />
            <div className="h-1 w-2.5 rounded-full bg-muted/25" />
          </div>
          <div className="flex flex-1 flex-col justify-between p-2">
            <div className="space-y-1">
              <div className="ml-auto h-2 w-10 rounded-full bg-accent-soft" />
              <div className="h-1 w-12 rounded-full bg-text/20" />
              <div className="h-1 w-9 rounded-full bg-text/15" />
            </div>
            <div className="h-2.5 w-full rounded-full border border-border bg-surface" />
          </div>
        </div>
        {/* Right half: obsidian dark workbench */}
        <div data-astryx-theme={piScienceTheme.name} data-theme="dark" className="flex w-1/2 overflow-hidden border-l border-border/60 bg-bg">
          <div className="flex flex-1 flex-col justify-between p-2">
            <div className="space-y-1">
              <div className="ml-auto h-2 w-10 rounded-full bg-accent-soft" />
              <div className="h-1 w-12 rounded-full bg-text/25" />
              <div className="h-1 w-8 rounded-full bg-text/15" />
            </div>
            <div className="flex items-center justify-end rounded-full border border-border bg-surface-raised px-1 py-0.5">
              <div className="h-1.5 w-1.5 rounded-full bg-accent" />
            </div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div aria-hidden="true" data-astryx-theme={piScienceTheme.name} data-theme={mode} className="flex h-[76px] overflow-hidden rounded-small border border-border bg-bg">
      <div className="flex w-11 shrink-0 flex-col gap-1.5 border-r border-faint bg-sidebar p-2">
        <div className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-[4px] bg-accent" />
          <span className="h-1 w-4 rounded-full bg-text/30" />
        </div>
        <div className="mt-1 h-2 w-full rounded-[3px] bg-surface-raised shadow-sm ring-1 ring-border/60" />
        <div className="h-1 w-5 rounded-full bg-muted/30" />
        <div className="h-1 w-6 rounded-full bg-muted/20" />
      </div>
      <div className="flex flex-1 flex-col justify-between p-2.5">
        <div className="space-y-1.5">
          <div className="ml-auto h-2.5 w-14 rounded-full bg-accent-soft" />
          <div className="h-1.5 w-3/4 rounded-full bg-text/20" />
          <div className="h-1.5 w-1/2 rounded-full bg-text/15" />
        </div>
        <div className="flex h-3.5 items-center justify-end rounded-full border border-border bg-surface-raised px-1">
          <span className="h-2 w-2 rounded-full bg-accent" />
        </div>
      </div>
    </div>
  );
}

export function GeneralTab() {
  const { t } = useTranslation();
  const systemTheme = useSyncExternalStore(subscribeSystemTheme, resolveSystemTheme, () => "light");
  const theme = useUiStore((state) => state.theme);
  const setTheme = useUiStore((state) => state.setTheme);
  const locale = useUiStore((state) => state.locale);
  const setLocale = useUiStore((state) => state.setLocale);
  const previewPaneSide = useUiStore((state) => state.previewPaneSide);
  const setPreviewPaneSide = useUiStore((state) => state.setPreviewPaneSide);
  const previewFileTreeSide = useUiStore((state) => state.previewFileTreeSide);
  const setPreviewFileTreeSide = useUiStore((state) => state.setPreviewFileTreeSide);
  return (
    <div className="space-y-8">
      <Section title={t("settings.appearance.label")}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {THEMES.map(({ value, icon: ThemeIcon }) => {
            const active = theme === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => setTheme(value)}
                className={cn(
                  "group rounded-card p-3 text-left outline-none transition-[background-color,box-shadow] duration-fast ease-standard focus-visible:ring-2 focus-visible:ring-accent",
                  active
                    ? "bg-accent-soft ring-1 ring-accent-border"
                    : "bg-surface-2 ring-1 ring-border hover:bg-surface-hover",
                )}
              >
                <ThemePreviewThumb mode={value} resolvedSystem={systemTheme} />
                <span className="mt-2.5 flex items-center justify-between gap-2 text-ui-label font-medium text-text">
                  <span className="flex items-center gap-1.5">
                    <ThemeIcon size={14} className={active ? "text-accent" : "text-muted"} />
                    {t(`settings.appearance.${value}`)}
                  </span>
                  {active && (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-accent text-accent-fg">
                      <Check size={10} strokeWidth={2.5} />
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </Section>
      <Section variant="list">
        <SettingsRow label={t("settings.language.label")}>
          <SettingsSelectMenu variant="settings" align="end" ariaLabel={t("settings.language.label")} value={locale} options={[{ value: "system", label: t("settings.language.system") }, ...shippedLocales.map((entry) => ({ value: entry.code, label: entry.label }))]} className="settings-row-field" onSelect={setLocale} />
        </SettingsRow>
        <SettingsRow label={t("settings.layout.panelOrder.label")}>
          <SettingsSelectMenu variant="settings" align="end" ariaLabel={t("settings.layout.panelOrder.label")} value={previewPaneSide} options={[{ value: "right", label: t("settings.layout.panelOrder.conversationPreview") }, { value: "left", label: t("settings.layout.panelOrder.previewConversation") }]} className="settings-row-field" onSelect={(next) => setPreviewPaneSide(next as "left" | "right")} />
        </SettingsRow>
        <SettingsRow label={t("settings.layout.fileTreeSide.label")}>
          <SettingsSelectMenu variant="settings" align="end" ariaLabel={t("settings.layout.fileTreeSide.label")} value={previewFileTreeSide} options={[{ value: "left", label: t("settings.layout.fileTreeSide.left") }, { value: "right", label: t("settings.layout.fileTreeSide.right") }]} className="settings-row-field" onSelect={(next) => setPreviewFileTreeSide(next as "left" | "right")} />
        </SettingsRow>
      </Section>
    </div>
  );
}
