import type { ReactNode, Ref } from "react";
import { useLayoutEffect, useRef } from "react";
import { ChevronLeft, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/ui";
import { IconButton } from "../ui/Icon";

const headerButton = "h-11 w-11 md:h-9 md:w-9 hover:bg-surface-hover";

/** Keep the dialog's columns and header in place while the first chunk loads. */
export function SettingsFrame({
  title,
  scope,
  isNarrow,
  navigation,
  mobileMenuOpen,
  onBack,
  onClose,
  activeTabId,
  scrollRef,
  children,
}: {
  title: string;
  scope?: ReactNode;
  isNarrow: boolean;
  navigation?: ReactNode;
  mobileMenuOpen: boolean;
  onBack?: () => void;
  onClose?: () => void;
  activeTabId?: string;
  scrollRef?: Ref<HTMLDivElement>;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const frameRef = useRef<HTMLDivElement>(null);
  const lastFocused = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    const previous = lastFocused.current;
    const active = document.activeElement;
    if (!frame || !previous?.isConnected || previous.getClientRects().length) return;
    if (active !== previous && active !== document.body) return;

    const visibleClose = Array.from(frame.querySelectorAll<HTMLElement>("[data-settings-close]"))
      .find((button) => button.getClientRects().length > 0);
    const tab = activeTabId && frame.querySelector<HTMLElement>(`#${activeTabId}`);
    const panel = frame.querySelector<HTMLElement>('[role="tabpanel"]');
    const destination = previous.hasAttribute("data-settings-close")
      ? visibleClose
      : tab && tab.getClientRects().length ? tab : panel;
    destination?.focus();
  }, [isNarrow, activeTabId]);

  return (
    <div
      ref={frameRef}
      className="settings-frame"
      onFocusCapture={(event) => {
        if (event.target instanceof HTMLElement && event.currentTarget.contains(event.target)) lastFocused.current = event.target;
      }}
      onBlurCapture={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) lastFocused.current = null;
      }}
    >
      <aside className={cn("settings-navigation settings-scroll md:flex", mobileMenuOpen ? "flex" : "hidden")}>
        <div className="settings-navigation-header">
          <h2 className="text-base font-semibold text-text">{t("nav.settings")}</h2>
          <IconButton data-settings-close icon={X} label={t("common.close")} size="standard" className={cn(headerButton, "md:hidden")} onClick={onClose} />
        </div>
        {navigation}
        {!navigation && mobileMenuOpen && <SettingsLoading className="md:hidden" />}
      </aside>
      <div
        ref={scrollRef}
        id={activeTabId && "settings-tabpanel"}
        role={activeTabId ? "tabpanel" : undefined}
        aria-labelledby={activeTabId}
        tabIndex={activeTabId ? 0 : undefined}
        className={cn("settings-panel settings-scroll", mobileMenuOpen && "hidden md:block")}
      >
        <header className="settings-panel-header">
          <div className="flex min-w-0 items-center gap-2">
            {onBack && <IconButton icon={ChevronLeft} label={t("settings.backToSettings")} size="standard" className={cn(headerButton, "-ml-2 md:hidden")} onClick={onBack} />}
            <div className="min-w-0">
              <h1 id="settings-panel-title" className="settings-panel-title">{title}</h1>
              {scope && <p className="settings-panel-scope">{scope}</p>}
            </div>
          </div>
          <IconButton data-settings-close icon={X} label={t("common.close")} size="standard" className={headerButton} onClick={onClose} />
        </header>
        <div className="settings-panel-content">{children}</div>
      </div>
    </div>
  );
}

export function SettingsLoading({ className }: { className?: string }) {
  const { t } = useTranslation();
  return <p role="status" className={cn("text-sm text-muted", className)}>{t("common.loading")}</p>;
}
