import { lazy, Suspense, useEffect } from "react";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { useTranslation } from "react-i18next";
import { useRuntimeStore } from "../../lib/agent-runtime";
import { useUiStore } from "../../lib/ui";
import { Dialog } from "../ui/Dialog";
import { SettingsFrame, SettingsLoading } from "./SettingsFrame";
import { loadSettingsContent } from "./settings-loading";
import { SettingsDraftProvider } from "./settings-draft";

const desktopHeight = "min(88dvh, 720px)";

/** The settings content (vertical nav + tabs) is the heavy part; it only
 *  loads once the dialog is first opened. */
const SettingsContent = lazy(() => loadSettingsContent().then((m) => ({ default: m.SettingsContent })));

/** Floating settings dialog: one instance mounted at the layout root,
 *  driven entirely by the UI store, floating above every page.
 *
 *  A single Dialog host covers both breakpoints: narrow screens pin it to the
 *  bottom edge as a sheet, desktop centers it. The host is never swapped, so
 *  everything inside keeps its state on resize instead of remounting. */
export function SettingsDialog() {
  const { t } = useTranslation();
  const settingsOpen = useUiStore((s) => s.settingsOpen);
  const mobileMenuOpen = useUiStore((s) => s.settingsMobileMenuOpen);
  const settingsScope = useUiStore((s) => s.settingsScope);
  const closeSettings = useUiStore((s) => s.closeSettings);
  const pendingInteraction = useRuntimeStore((s) => s.pendingInteraction);
  const isNarrow = useMediaQuery("(max-width: 767px)", false);

  // The conversation blocks on agent interaction requests until the user responds;
  // never leave that request hidden behind the modal.
  useEffect(() => {
    if (settingsOpen && pendingInteraction) closeSettings();
  }, [settingsOpen, pendingInteraction, closeSettings]);

  const handleOpenChange = (open: boolean) => {
    if (!open) closeSettings();
  };

  const fallback = (
    <SettingsFrame title={t("nav.settings")} isNarrow={isNarrow} mobileMenuOpen={mobileMenuOpen} onClose={closeSettings}>
      <SettingsLoading />
    </SettingsFrame>
  );

  const body = settingsOpen ? (
    <Suspense fallback={fallback}>
      <SettingsContent scope={settingsScope} onClose={closeSettings} />
    </Suspense>
  ) : null;
  // The section is navigation, not identity: an external jump while the dialog is
  // open keeps this provider (and any in-progress draft) and only moves the active tab.
  const draftKey = `${settingsScope === null ? "global" : `workspace:${settingsScope}`}:${settingsOpen ? "open" : "closed"}`;

  return (
    <SettingsDraftProvider key={draftKey}>
      <Dialog
        isOpen={settingsOpen}
        onOpenChange={handleOpenChange}
        aria-label={t("nav.settings")}
        width={isNarrow ? "100vw" : "min(940px, calc(100vw - 40px))"}
        maxHeight={isNarrow ? "100dvh" : desktopHeight}
        position={isNarrow ? { bottom: 0, start: 0, end: 0 } : undefined}
        style={isNarrow ? { height: "100dvh", maxWidth: "100vw" } : { height: desktopHeight }}
        padding={0}
        purpose="info"
        className="ui-dialog overflow-hidden"
      >
        <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
          {body}
        </div>
      </Dialog>
    </SettingsDraftProvider>
  );
}
