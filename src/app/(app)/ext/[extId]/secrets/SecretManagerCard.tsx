"use client";

import { useEffect, useState } from "react";

export type SecretRow = {
  name: string;
  description: string;
  is_set: boolean;
  last_accessed_at: number | null;
  write_mode?: "user" | "extension" | "both";
};

export type WebhookEntry = {
  path: string;        // e.g. "/callback"
  method: string;      // "GET" / "POST"
};

type Props = {
  extId: string;
  initialSecrets: SecretRow[];
  initialWebhooks?: WebhookEntry[];
};

/**
 * SecretManagerCard: EXT-SECRETS-V1 user-facing UI.
 *
 * Federal contract:
 * - input type="password" only (browser-blind; no autocomplete)
 * - state reset to "" on submit / cancel (no in-memory plaintext lingers)
 * - no "show password" toggle, no copy-to-clipboard
 * - DELETE requires explicit confirm()
 * - For write_mode=extension secrets: input is read-only with helper text
 *   (the extension writes those itself, e.g. OAuth refresh tokens)
 */
export function SecretManagerCard({ extId, initialSecrets, initialWebhooks }: Props) {
  const [secrets, setSecrets] = useState<SecretRow[]>(initialSecrets);
  const [editing, setEditing] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function refresh() {
    const r = await fetch(`/api/extensions/${extId}/secrets`, {
      cache: "no-store",
    });
    if (r.ok) setSecrets(await r.json());
  }

  async function handleSave(name: string) {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch(
        `/api/extensions/${extId}/secrets/${encodeURIComponent(name)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ value }),
        },
      );
      if (!r.ok) {
        const body = await r.json().catch(() => ({} as any));
        const code = body?.detail?.error_code || `HTTP ${r.status}`;
        throw new Error(code);
      }
      setValue("");
      setEditing(null);
      await refresh();
    } catch (e: any) {
      setErr(e?.message || "save failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(name: string) {
    if (!confirm(`Delete secret "${name}"? This cannot be undone.`)) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch(
        `/api/extensions/${extId}/secrets/${encodeURIComponent(name)}`,
        { method: "DELETE" },
      );
      if (!r.ok) {
        const body = await r.json().catch(() => ({} as any));
        const code = body?.detail?.error_code || `HTTP ${r.status}`;
        throw new Error(code);
      }
      await refresh();
    } catch (e: any) {
      setErr(e?.message || "delete failed");
    } finally {
      setBusy(false);
    }
  }

  function handleCancel() {
    setValue("");
    setEditing(null);
    setErr(null);
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold">Secrets</h2>
      <p className="text-sm text-muted-foreground">
        Encrypted credentials this extension needs (API keys, OAuth tokens, etc.).
        Values are stored encrypted in Vault, they are never visible to admins
        or in logs.
      </p>

      {initialWebhooks && initialWebhooks.length > 0 && (
        <div className="rounded border border-blue-300 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-100 space-y-2">
          <p className="font-medium">OAuth / webhook callback URLs for this extension</p>
          <p className="text-xs text-blue-800/80 dark:text-blue-200/80">
            Register these <em>exactly</em> in the provider&apos;s developer console
            (Spotify Dashboard → app → Settings → Redirect URIs, etc.) before you paste credentials below.
          </p>
          <ul className="space-y-1.5">
            {initialWebhooks.map((w) => {
              const url = `https://panel.imperal.io/v1/ext/${encodeURIComponent(extId)}/webhook${w.path.startsWith("/") ? w.path : "/" + w.path}`;
              return (
                <li key={w.path + w.method} className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-blue-200/60 px-1.5 py-0.5 font-mono text-[10px] uppercase dark:bg-blue-900/60">
                    {w.method}
                  </span>
                  <code className="break-all rounded bg-white/70 px-1.5 py-0.5 text-xs dark:bg-blue-900/30">
                    {url}
                  </code>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(url)}
                    className="rounded border border-blue-400 px-2 py-0.5 text-xs hover:bg-blue-100 dark:border-blue-600 dark:hover:bg-blue-800/50"
                    aria-label={`Copy ${url}`}
                  >
                    Copy
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {err && (
        <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-700 dark:bg-red-900/30 dark:text-red-200">
          Error: {err}
        </div>
      )}

      {secrets.length === 0 ? (
        <div className="rounded border border-dashed border-gray-300 px-4 py-6 text-sm text-muted-foreground space-y-2">
          <p className="font-medium text-foreground">This extension does not declare any secrets.</p>
          <p>
            If you are the developer of <code className="rounded bg-gray-100 px-1 dark:bg-gray-800">{extId}</code>, add an
            {' '}<code className="rounded bg-gray-100 px-1 dark:bg-gray-800">@ext.secret(...)</code> declaration to your
            {' '}<code className="rounded bg-gray-100 px-1 dark:bg-gray-800">app.py</code> and redeploy:
          </p>
          <pre className="overflow-x-auto rounded bg-gray-900 px-3 py-2 text-xs text-gray-100"><code>{`ext.secret(
    name="my_api_key",
    description="Your API key, paste from provider dashboard.",
    required=True,
    write_mode="user",
    max_bytes=200,
)(lambda: None)`}</code></pre>
          <p>
            After deploy, the secret appears here with a <strong>Set value</strong> button.
            {' '}See <a className="underline" target="_blank" rel="noreferrer" href="https://docs.imperal.io/en/sdk/decorator-secret-reference/">@ext.secret reference</a>.
          </p>
        </div>
      ) : (
        <div className="divide-y rounded border">
          {secrets.map((s) => (
            <div key={s.name} className="p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base">{s.is_set ? "●" : "○"}</span>
                <code className="rounded bg-gray-100 px-1.5 py-0.5 text-sm dark:bg-gray-800">
                  {s.name}
                </code>
                <span
                  className={
                    "rounded px-2 py-0.5 text-xs " +
                    (s.is_set
                      ? "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200"
                      : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400")
                  }
                >
                  {s.is_set ? "Set" : "Not set"}
                </span>
                <div className="ml-auto flex gap-2">
                  {s.is_set && s.write_mode !== "extension" && editing !== s.name && (
                    <button
                      type="button"
                      className="rounded border px-2 py-0.5 text-xs hover:bg-gray-50 dark:hover:bg-gray-800"
                      onClick={() => {
                        setEditing(s.name);
                        setValue("");
                        setErr(null);
                      }}
                      disabled={busy}
                    >
                      Rotate
                    </button>
                  )}
                  {s.is_set && (
                    <button
                      type="button"
                      className="rounded border border-red-300 px-2 py-0.5 text-xs text-red-700 hover:bg-red-50 dark:border-red-700 dark:text-red-300 dark:hover:bg-red-900/30"
                      onClick={() => handleDelete(s.name)}
                      disabled={busy}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
              <p className="ml-7 mt-1 text-sm text-muted-foreground">
                {s.description}
              </p>
              {s.write_mode === "extension" && (
                <p className="ml-7 mt-1 text-xs italic text-muted-foreground">
                  (extension-write only, you can't enter values here; the
                  extension will write this after you authorize it)
                </p>
              )}
              {s.last_accessed_at && (
                <p className="ml-7 mt-1 text-xs text-muted-foreground">
                  Last read:{" "}
                  {new Date(s.last_accessed_at * 1000).toLocaleString()}
                </p>
              )}
              {(editing === s.name || (!s.is_set && s.write_mode !== "extension")) && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSave(s.name);
                  }}
                  className="ml-7 mt-3 flex flex-wrap items-center gap-2"
                >
                  <input
 type="password"
 value={value}
 onChange={(e) => setValue(e.target.value)}
 placeholder="paste value…"
 className="field-chrome min-w-[260px] flex-1 rounded border px-2 py-1 font-mono text-sm dark:"
 autoComplete="new-password"
 autoFocus
 spellCheck={false}
 />
                  <button
                    type="submit"
                    disabled={busy || !value}
                    className="rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={handleCancel}
                    disabled={busy}
                    className="rounded border px-3 py-1 text-xs hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Auto-refresh on focus return: helps when user opens the page,
// runs OAuth flow in another tab, comes back, list reflects new secrets.
export function useRefreshOnFocus(callback: () => void) {
  useEffect(() => {
    const handler = () => callback();
    window.addEventListener("focus", handler);
    return () => window.removeEventListener("focus", handler);
  }, [callback]);
}
