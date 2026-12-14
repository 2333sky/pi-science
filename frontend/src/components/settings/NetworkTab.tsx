import { SettingsSelectMenu } from "./SettingsSelectMenu";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiRequest } from "../../lib/client/api";
import { Section } from "./Section";

type Profile = "analysis" | "mcp";
type Rule = { domain: string; profile: Profile; decision: "allow" | "deny"; createdAt: string };
type NetworkSettings = { revision: number; defaultsVersion?: number; rules: Rule[]; profiles: Record<Profile, { defaultDomains?: string[]; allowedDomains: string[]; deniedDomains: string[] }> };

export function NetworkTab() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<NetworkSettings | null>(null);
  const [profile, setProfile] = useState<Profile>("analysis");
  const [domain, setDomain] = useState("");
  const [decision, setDecision] = useState<"allow" | "deny">("allow");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    apiRequest<NetworkSettings>("/api/settings/network").then((value) => { if (active) setData((current) => (current && current.revision > value.revision ? current : value)); }).catch((reason) => { if (active) setError(String(reason.message ?? reason)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [setData]);
  async function mutate(method: "POST" | "DELETE", body: unknown) {
    setBusy(true); setError(null);
    try {
      await apiRequest("/api/settings/network", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      setData(await apiRequest<NetworkSettings>("/api/settings/network"));
      if (method === "POST") setDomain("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  }
  return <div className="space-y-7">
    <p className="text-ui-label leading-relaxed text-settings-secondary">{t("settings.network.description")}</p>
    {error && <p role="alert" className="text-ui-label text-error-text">{error}</p>}
    {!data ? loading ? <p role="status">{t("common.loading")}</p> : null : <>
      <Section title={t("settings.network.rules")}>
        <p className="text-xs leading-5 text-muted">{t("settings.network.scope")}</p>
        <details className="mb-3 mt-1 text-xs leading-5 text-muted">
          <summary className="w-fit cursor-pointer rounded-small text-link focus-visible:outline-2 focus-visible:outline-accent">
            {t("settings.network.addressDetails")}
          </summary>
          <ul className="mt-2 list-disc space-y-1 ps-4">
            <li>{t("settings.network.urlRule")}</li>
            <li>{t("settings.network.hostRule")}</li>
            <li>{t("settings.network.tunnelRule")}</li>
          </ul>
        </details>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); void mutate("POST", { profile, domain, decision }); }}>
          <div className="flex flex-col gap-1 text-[13px] text-settings-secondary"><span>{t("settings.network.profile")}</span><SettingsSelectMenu variant="settings" ariaLabel={t("settings.network.profile")} value={profile} disabled={busy} onSelect={(next) => setProfile(next as Profile)} options={["analysis","mcp"].map((value) => ({ value, label: t(`settings.network.${value}`) }))} /></div>
          <label className="min-w-0 flex-[1_1_12rem] text-[13px] text-settings-secondary">{t("settings.network.domain")}<input value={domain} onChange={(event) => setDomain(event.target.value)} disabled={busy} maxLength={8192} required placeholder="https://api.company.internal/v1" className="settings-field mt-1 block" /></label>
          <div className="flex flex-col gap-1 text-[13px] text-settings-secondary"><span>{t("settings.network.decision")}</span><SettingsSelectMenu variant="settings" ariaLabel={t("settings.network.decision")} value={decision} disabled={busy} onSelect={(next) => setDecision(next as "allow" | "deny")} options={["allow","deny"].map((value) => ({ value, label: t(`settings.network.${value}`) }))} /></div>
          <button type="submit" disabled={busy || !domain.trim()} className="settings-control rounded-input bg-accent-fill px-3 text-sm text-accent-fg disabled:opacity-50">{t("settings.network.save")}</button>
        </form>
        <ul className="mt-4 divide-y divide-faint">
          {data.rules.map((rule) => <li key={`${rule.profile}:${rule.domain}`} className="flex items-center justify-between gap-3 py-3 text-ui-label">
            <div className="min-w-0"><span className="break-all font-mono">{rule.domain}</span><span className="ml-2 text-muted">{t(`settings.network.${rule.profile}`)}</span><span className={rule.decision === "deny" ? "ml-2 text-error-text" : "ml-2 text-ok-text"}>{t(`settings.network.${rule.decision}`)}</span></div>
            <button type="button" disabled={busy} aria-label={`${t("settings.network.remove")} ${rule.domain}`} onClick={() => void mutate("DELETE", { profile: rule.profile, domain: rule.domain })} className="settings-control shrink-0 rounded-input px-3 text-xs text-error-text hover:bg-surface-hover disabled:opacity-50">{t("settings.network.remove")}</button>
          </li>)}
        </ul>
        {data.rules.length === 0 && <p className="mt-3 text-ui-label text-muted">{t("settings.network.empty")}</p>}
      </Section>
      <Section title={t("settings.network.operator")}>
        <p className="mb-3 text-[13px] text-settings-secondary">{t("settings.network.operatorHelp")}</p>
        {(["analysis", "mcp"] as const).map((role) => <div key={role} className="mb-3 text-ui-label"><h3 className="font-medium">{t(`settings.network.${role}`)}</h3><p className="mt-1 [overflow-wrap:anywhere] text-ui-caption text-muted">{t("settings.network.defaults", { version: data.defaultsVersion ?? 1 })}: {data.profiles[role].defaultDomains?.join(", ") || "—"}</p><p className="mt-1 [overflow-wrap:anywhere] text-ui-caption text-muted">{t("settings.network.allow")}: {data.profiles[role].allowedDomains.join(", ") || "—"}</p><p className="mt-1 [overflow-wrap:anywhere] text-ui-caption text-muted">{t("settings.network.deny")}: {data.profiles[role].deniedDomains.join(", ") || "—"}</p></div>)}
      </Section>
    </>}
  </div>;
}
