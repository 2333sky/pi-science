import { useState } from "react";
import { useTranslation } from "react-i18next";
import { request, responseError } from "../../../lib/client/http";

import { SettingsRow } from "../SettingsRow";
import { SettingsToggle } from "../SettingsToggle";

/** Server-persisted switch for automatic citation verification. The value
 *  lives in config.json, so it applies to every workspace and survives a
 *  browser restart. */
export function CitationAutoVerifySettings({ enabled, onSaved }: { enabled: boolean; onSaved: () => Promise<void> }) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const save = async (next: boolean) => {
    setSaving(true); setError("");
    try {
      const res = await request("/api/settings/citation-auto-verify", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: next }) });
      const data = await res.json();
      if (!res.ok) throw new Error(responseError(data, t("settings.citationAutoVerify.saveError")));
      await onSaved();
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); } finally { setSaving(false); }
  };
  const label = t("settings.citationAutoVerify.title");
  return <>
    <SettingsRow label={label} description={t("settings.citationAutoVerify.description")} inline>
      <SettingsToggle label={label} checked={enabled} disabled={saving} onChange={(next) => void save(next)} />
    </SettingsRow>
    {error && <p role="alert" className="text-ui-caption text-error-text">{error}</p>}
  </>;
}
