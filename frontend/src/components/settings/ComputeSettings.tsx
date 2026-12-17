import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  Server,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { apiRequest } from "../../lib/client/api";
import { cn } from "../../lib/ui";
import { queryClient } from "../../lib/client/query-client";
import { Section } from "./Section";
import { SettingsRow } from "./SettingsRow";
import { SettingsSelectMenu } from "./SettingsSelectMenu";

type AuthMethod = "key" | "password";

interface Machine {
  label: string;
  host: string;
  user: string;
  port: number;
  identity_file: string;
  scheduler: string;
  auth_method?: AuthMethod;
}

interface ProbeResult {
  reachable?: boolean;
  hostname?: string;
  os?: string;
  cores?: number;
  memory?: string;
  gpus?: number;
  has_slurm?: boolean;
  error?: string;
}

interface ComputeForm extends Machine {
  auth_method: AuthMethod;
  password: string;
}

interface ComputeSettingsProps {
  workspaceCwd: string | null;
}

const EMPTY_FORM: ComputeForm = {
  host: "",
  label: "",
  user: "",
  port: 22,
  identity_file: "~/.ssh/id_rsa",
  scheduler: "",
  auth_method: "key",
  password: "",
};

const fieldClass = "settings-field placeholder:text-muted";

function ProbeDetails({ result }: { result: ProbeResult }) {
  const { t } = useTranslation();
  if (!result.reachable) {
    return (
      <div className="mt-3 flex items-start gap-2 rounded-input border border-error/20 bg-error/5 px-3 py-2.5 text-xs text-error-text" role="status">
        <AlertCircle size={15} className="mt-0.5 shrink-0" />
        <span>{result.error || t("settings.computePage.unreachable")}</span>
      </div>
    );
  }

  const details = [
    [t("settings.computePage.remoteHostname"), result.hostname || "—"],
    [t("settings.computePage.os"), result.os || "—"],
    [t("settings.computePage.cores"), result.cores ?? "—"],
    [t("settings.computePage.memory"), result.memory || "—"],
    [t("settings.computePage.gpus"), result.gpus ?? "—"],
    ["Slurm", result.has_slurm ? t("settings.computePage.yes") : t("settings.computePage.no")],
  ];

  return (
    <div className="mt-3 rounded-input border border-success/20 bg-success/5 p-3" role="status">
      <div className="mb-3 flex items-center gap-2 text-xs font-medium text-success">
        <CheckCircle2 size={15} />
        {t("settings.computePage.reachable")}
      </div>
      <dl className="grid grid-cols-2 gap-x-5 gap-y-2 sm:grid-cols-3">
        {details.map(([label, value]) => (
          <div key={String(label)} className="min-w-0">
            <dt className="text-ui-caption font-medium text-muted">{label}</dt>
            <dd className="mt-0.5 truncate font-mono text-[11px] text-text" title={String(value)}>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function ComputeSettings({ workspaceCwd }: ComputeSettingsProps) {
  const { t } = useTranslation();
  const [machines, setMachines] = useState<Machine[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<ComputeForm>(EMPTY_FORM);
  const [adding, setAdding] = useState(false);
  const [draftProbe, setDraftProbe] = useState<true | ProbeResult>();
  const [probing, setProbing] = useState<Record<string, true | ProbeResult>>({});
  const [savedPasswords, setSavedPasswords] = useState<Record<string, string>>({});
  const [showPassword, setShowPassword] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");

  const computeCwd = workspaceCwd || ".";
  const workspaceQuery = `?cwd=${encodeURIComponent(computeCwd)}`;

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await queryClient.fetchQuery({
        queryKey: ["compute", "machines", computeCwd],
        queryFn: () => apiRequest<{ machines?: Machine[] }>(`/api/compute/machines?cwd=${encodeURIComponent(computeCwd)}`),
        staleTime: 0,
      });
      if (signal?.aborted) return;
      setMachines(data.machines || []);
      setError("");
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [computeCwd]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const probe = async (input: Machine & { password?: string }): Promise<ProbeResult> => apiRequest<ProbeResult>(`/api/compute/probe${workspaceQuery}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  const handleAdd = async () => {
    if (!form.host.trim()) return;
    setAdding(true);
    setError("");
    try {
      const { password: _password, ...machine } = form;
      await apiRequest(`/api/compute/machines${workspaceQuery}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(machine),
      });
      setForm(EMPTY_FORM);
      setDraftProbe(undefined);
      await queryClient.invalidateQueries({ queryKey: ["compute", "machines", computeCwd] });
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setAdding(false);
    }
  };

  const handleDraftProbe = async () => {
    if (!form.host.trim()) return;
    setDraftProbe(true);
    setError("");
    try {
      setDraftProbe(await probe(form));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setDraftProbe({ reachable: false, error: message });
    }
  };

  const handleDelete = async (label: string) => {
    try {
      await apiRequest(`/api/compute/machines/${encodeURIComponent(label)}${workspaceQuery}`, { method: "DELETE" });
      await queryClient.invalidateQueries({ queryKey: ["compute", "machines", computeCwd] });
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const handleProbe = async (machine: Machine) => {
    setProbing((current) => ({ ...current, [machine.label]: true }));
    try {
      const info = await probe({ ...machine, password: machine.auth_method === "password" ? savedPasswords[machine.label] : undefined });
      setProbing((current) => ({ ...current, [machine.label]: info }));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setProbing((current) => ({ ...current, [machine.label]: { reachable: false, error: message } }));
    }
  };

  if (loading) return <div role="status" className="text-sm text-muted">{t("common.loading")}</div>;

  return (
    <div className="space-y-8">
      <Section title={t("settings.computePage.savedMachines")} variant="list">
        {machines.length === 0 ? (
          <p className="py-3 text-xs text-muted">{t("settings.computePage.empty")}</p>
        ) : machines.map((machine) => {
          const result = probing[machine.label];
          const passwordAuth = machine.auth_method === "password";
          return (
            <article key={machine.label} className="settings-list-item py-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-48">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="break-all text-sm font-medium text-text">{machine.label}</span>
                    <span className="text-ui-caption text-muted">{passwordAuth ? t("settings.computePage.password") : t("settings.computePage.sshKey")}</span>
                    {machine.scheduler && <span className="text-ui-caption font-medium text-accent">{machine.scheduler}</span>}
                  </div>
                  <p className="mt-1 break-all font-mono text-xs text-muted">{machine.user ? `${machine.user}@` : ""}{machine.host}:{machine.port}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => void handleProbe(machine)} disabled={result === true || (passwordAuth && !savedPasswords[machine.label])} className="flex settings-control items-center gap-1.5 rounded-input px-3 text-[11px] text-link hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40">
                    {result === true ? <Loader2 size={13} className="animate-spin" /> : <Server size={13} />}
                    {result === true ? t("settings.computePage.testing") : t("settings.computePage.testConnection")}
                  </button>
                  <button type="button" onClick={() => void handleDelete(machine.label)} className="settings-control flex min-w-11 items-center justify-center rounded-input text-error-text hover:bg-error/10" aria-label={t("common.delete")}><Trash2 size={14} /></button>
                </div>
              </div>

              {passwordAuth && (
                <label className="mt-3 block space-y-1.5 text-[11px] font-medium text-muted">
                  <span>{t("settings.computePage.passwordForProbe")}</span>
                  <span className="relative block max-w-sm">
                    <input type={showPassword[machine.label] ? "text" : "password"} value={savedPasswords[machine.label] || ""} onChange={(event) => setSavedPasswords((current) => ({ ...current, [machine.label]: event.target.value }))} className={cn(fieldClass, "pr-11")} autoComplete="off" />
                    <button type="button" onClick={() => setShowPassword((current) => ({ ...current, [machine.label]: !current[machine.label] }))} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted hover:text-text" aria-label={t("settings.computePage.togglePassword")}>
                      {showPassword[machine.label] ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </span>
                  <span className="block font-normal text-muted/75">{t("settings.computePage.passwordNotSaved")}</span>
                </label>
              )}
              {result && result !== true && <ProbeDetails result={result} />}
            </article>
          );
        })}
      </Section>

      <Section title={t("settings.computePage.newMachine")} variant="list">
        <SettingsRow label={t("settings.computePage.label")} htmlFor="compute-label">
          <input id="compute-label" value={form.label} onChange={(event) => setForm({ ...form, label: event.target.value })} placeholder={t("settings.computePage.labelPlaceholder")} className={cn(fieldClass, "settings-row-field")} />
        </SettingsRow>
        <SettingsRow label={t("settings.computePage.hostname")} htmlFor="compute-host">
          <input id="compute-host" value={form.host} onChange={(event) => setForm({ ...form, host: event.target.value })} placeholder="compute.example.org" className={cn(fieldClass, "settings-row-wide-field font-mono")} />
        </SettingsRow>
        <SettingsRow label={t("settings.computePage.user")} htmlFor="compute-user">
          <input id="compute-user" value={form.user} onChange={(event) => setForm({ ...form, user: event.target.value })} placeholder={t("settings.computePage.userPlaceholder")} className={cn(fieldClass, "settings-row-field")} />
        </SettingsRow>
        <SettingsRow label={t("settings.computePage.port")} htmlFor="compute-port">
          <input id="compute-port" type="number" min={1} max={65535} value={form.port} onChange={(event) => setForm({ ...form, port: Number(event.target.value) })} className={cn(fieldClass, "settings-row-short-field font-mono")} />
        </SettingsRow>
        <SettingsRow label={t("settings.computePage.scheduler")}>
            <SettingsSelectMenu
              variant="settings" desktopValueAlign="start"
              className="settings-row-field"
              ariaLabel={t("settings.computePage.scheduler")}
              value={form.scheduler}
              options={[
                { value: "", label: t("settings.computePage.directSsh") },
                { value: "slurm", label: "Slurm" },
              ]}
              onSelect={(next) => setForm({ ...form, scheduler: next })}
            />
        </SettingsRow>
        <SettingsRow label={t("settings.computePage.authMethod")}>
          <div role="group" aria-label={t("settings.computePage.authMethod")} className="settings-row-field flex gap-1.5">
            {(["key", "password"] as const).map((method) => (
              <button key={method} type="button" onClick={() => setForm({ ...form, auth_method: method })} aria-pressed={form.auth_method === method} className={cn("flex settings-control min-w-0 flex-1 items-center justify-center gap-1 rounded-input border px-2 text-ui-caption transition-colors", form.auth_method === method ? "border-accent bg-accent/10 text-text" : "border-border bg-surface-2 text-muted hover:text-text")}>
                {method === "key" ? <KeyRound size={13} /> : <LockKeyhole size={13} />}
                {t(`settings.computePage.${method === "key" ? "sshKey" : "password"}`)}
              </button>
            ))}
          </div>
        </SettingsRow>
        {form.auth_method === "key" ? (
          <SettingsRow label={t("settings.computePage.identityFile")} htmlFor="compute-identity">
            <input id="compute-identity" value={form.identity_file} onChange={(event) => setForm({ ...form, identity_file: event.target.value })} className={cn(fieldClass, "settings-row-wide-field font-mono")} />
          </SettingsRow>
        ) : (
          <SettingsRow label={t("settings.computePage.password")} htmlFor="compute-password" description={t("settings.computePage.passwordNotSaved")}>
            <span className="settings-row-field">
              <span className="relative block">
                <input id="compute-password" type={showPassword.draft ? "text" : "password"} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className={cn(fieldClass, "pr-11")} autoComplete="new-password" />
                <button type="button" onClick={() => setShowPassword((current) => ({ ...current, draft: !current.draft }))} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted hover:text-text" aria-label={t("settings.computePage.togglePassword")}>
                  {showPassword.draft ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </span>
            </span>
          </SettingsRow>
        )}

        <div className="mt-2 flex flex-wrap items-center justify-end gap-2 border-t border-faint pt-3">
          <button type="button" onClick={() => void handleDraftProbe()} disabled={!form.host.trim() || draftProbe === true || (form.auth_method === "password" && !form.password)} className="flex settings-control items-center gap-2 rounded-input border border-border bg-surface-2 px-3 text-xs font-medium text-text hover:border-accent disabled:cursor-not-allowed disabled:opacity-40">
            {draftProbe === true ? <Loader2 size={14} className="animate-spin" /> : <Cpu size={14} />}
            {draftProbe === true ? t("settings.computePage.testing") : t("settings.computePage.testConnection")}
          </button>
          <button type="button" onClick={() => void handleAdd()} disabled={!form.host.trim() || adding} className="settings-control rounded-input bg-accent-fill px-3 text-xs font-medium text-accent-fg disabled:cursor-not-allowed disabled:opacity-40">
            {adding ? t("settings.computePage.adding") : t("settings.computePage.add")}
          </button>
        </div>
        <div>
          {draftProbe && draftProbe !== true && <ProbeDetails result={draftProbe} />}
          {error && <p role="alert" className="mt-3 text-xs text-error-text">{error}</p>}
        </div>
      </Section>
    </div>
  );
}
