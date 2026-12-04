'use client';
import { useState, useCallback } from 'react';

interface Rule {
  app_id: string;
  section_name: string;
  enabled: boolean;
  ttl_override: number | null;
  alert_config: Record<string, any>;
}

export default function AutomationsClient({ extensions, initialRules, promptRules }: {
  extensions: any[];
  initialRules: Rule[];
  promptRules?: any[];
}) {
  const [rules, setRules] = useState<Record<string, Rule>>(() => {
    const map: Record<string, Rule> = {};
    for (const r of initialRules) {
      map[`${r.app_id}:${r.section_name}`] = r;
    }
    return map;
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Prompt-based automation rules state
  const [promptRulesList, setPromptRulesList] = useState<any[]>(promptRules || []);
  const [newPrompt, setNewPrompt] = useState('');
  const [creating, setCreating] = useState(false);
  const [ruleError, setRuleError] = useState('');
  const [ruleCooldown, setRuleCooldown] = useState(60);
  const [ruleMaxIter, setRuleMaxIter] = useState(0);
  const [ruleMaxRuntime, setRuleMaxRuntime] = useState(168); // 7 days default

  const saveAll = useCallback(async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/automations', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.values(rules)),
      });
      if (res.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      }
    } finally {
      setSaving(false);
    }
  }, [rules]);

  const createRule = async () => {
    if (!newPrompt.trim() || creating) return;
    setCreating(true);
    setRuleError('');
    try {
      const res = await fetch('/api/automations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: newPrompt.trim(), cooldown_seconds: ruleCooldown, max_per_hour: 10, max_iterations: ruleMaxIter, trigger_filter: { max_execution_hours: ruleMaxRuntime } }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setRuleError(data.error || 'Failed to create rule');
        return;
      }
      const data = await res.json();
      if (data.error) {
        setRuleError(data.error);
      } else {
        setPromptRulesList(prev => [data, ...prev]);
        setNewPrompt('');
      }
    } catch (e: any) {
      setRuleError(e.message);
    } finally {
      setCreating(false);
    }
  };

  const updatePromptRule = async (ruleId: number, updates: Record<string, any>) => {
    try {
      const res = await fetch(`/api/automations?id=${ruleId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (res.ok) {
        setPromptRulesList(prev => prev.map(r => r.id === ruleId ? { ...r, ...updates } : r));
      }
    } catch {}
  };

  const deleteRule = async (ruleId: number) => {
    try {
      await fetch(`/api/automations?id=${ruleId}`, { method: 'DELETE' });
      setPromptRulesList(prev => prev.filter(r => r.id !== ruleId));
    } catch {}
  };

  return (
    <div className="h-full bg-app text-body flex flex-col">
      {/* Header */}
      <div className="h-12 bg-gray-900/50 border-b border-gray-800 flex items-center justify-between px-6 flex-shrink-0">
        <div>
          <h1 className="text-body text-sm font-semibold">My AI Cloud Agents</h1>
        </div>
        <button
          onClick={saveAll}
          disabled={saving}
          className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-all ${
            saved ? 'bg-green-900/30 text-green-400 border border-green-800/40'
              : 'bg-blue-600 hover:bg-blue-500 text-white'
          } disabled:opacity-50`}
        >
          {saved ? 'Saved' : saving ? 'Saving...' : 'Save All'}
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-3xl mx-auto">

          {/* Prompt-Based AI Cloud Agent Rules */}
          <div>
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">
              Automation Rules
            </h2>
            <p className="text-xs text-gray-500 mb-4">
              Describe what should happen automatically. The system understands natural language and executes actions on your behalf, sending emails, creating notes, waiting for replies, and more.
            </p>

            {/* Create rule input */}
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 mb-4">
              <textarea
 value={newPrompt}
 onChange={e => setNewPrompt(e.target.value)}
 placeholder="e.g., When I receive an urgent email, create a case in Sharelock and notify me..."
 className="field-chrome w-full border rounded-lg px-4 py-3 text-sm text-body focus:outline-none focus:border-blue-500 resize-none"
 rows={3}
 />
              {ruleError && (
                <p className="text-xs text-red-400 mt-2">{ruleError}</p>
              )}
              <div className="flex items-center gap-4 mt-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-400" title="Minimum time between runs. Prevents the automation from firing too frequently.">Cooldown:</span>
                  <select value={ruleCooldown} onChange={e => setRuleCooldown(Number(e.target.value))}
                    className="px-2 py-1 bg-gray-800 border border-gray-700 rounded text-xs text-body">
                    <option value={30}>30s</option>
                    <option value={60}>1 min</option>
                    <option value={120}>2 min</option>
                    <option value={300}>5 min</option>
                    <option value={600}>10 min</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-400" title="Total number of times this automation can trigger. After reaching the limit, it pauses automatically. 0 = unlimited.">Max runs:</span>
                  <select value={ruleMaxIter} onChange={e => setRuleMaxIter(Number(e.target.value))}
                    className="px-2 py-1 bg-gray-800 border border-gray-700 rounded text-xs text-body">
                    <option value={0}>Unlimited</option>
                    <option value={1}>1 time</option>
                    <option value={5}>5 times</option>
                    <option value={10}>10 times</option>
                    <option value={50}>50 times</option>
                    <option value={100}>100 times</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-400" title="How long this automation can run before being stopped. Includes wait time for replies.">Max runtime:</span>
                  <select value={ruleMaxRuntime} onChange={e => setRuleMaxRuntime(Number(e.target.value))}
                    className="px-2 py-1 bg-gray-800 border border-gray-700 rounded text-xs text-body">
                    <option value={1}>1 hour</option>
                    <option value={6}>6 hours</option>
                    <option value={24}>1 day</option>
                    <option value={72}>3 days</option>
                    <option value={168}>7 days</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end mt-3">
                <button
                  onClick={createRule}
                  disabled={creating || !newPrompt.trim()}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium rounded-lg disabled:opacity-50 transition-colors"
                >
                  {creating ? 'Creating...' : 'Create Rule'}
                </button>
              </div>
            </div>

            {/* Active rules list */}
            {promptRulesList.length > 0 && (
              <div className="space-y-2">
                {promptRulesList.map((rule: any) => (
                  <div key={rule.id} className="bg-gray-900 border border-gray-800 rounded-xl p-4 flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-body">{rule.prompt}</p>
                      {rule.interpretation && (
                        <p className="text-xs text-gray-500 mt-1 italic">{rule.interpretation}</p>
                      )}
                      <div className="flex items-center gap-4 mt-3 flex-wrap">
                        <div className="flex items-center gap-2">
                          <div
                            onClick={() => updatePromptRule(rule.id, { status: rule.status === 'active' ? 'paused' : 'active' })}
                            className={`w-9 h-5 rounded-full cursor-pointer transition-colors relative ${
                              rule.status === 'active' ? 'bg-blue-600' : 'bg-gray-700'
                            }`}>
                            <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                              rule.status === 'active' ? 'translate-x-4' : 'translate-x-0.5'
                            }`} />
                          </div>
                          <span className="text-xs text-gray-400">{rule.status === 'active' ? 'Active' : 'Paused'}</span>
                        </div>
                        <span className="text-xs text-gray-500">
                          Runs: {rule.trigger_count || 0}{rule.max_iterations > 0 ? ` / ${rule.max_iterations}` : ''}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-gray-500" title="Minimum time between runs. Prevents the automation from firing too frequently.">Interval:</span>
                          <select value={rule.cooldown_seconds || 60} onChange={e => updatePromptRule(rule.id, { cooldown_seconds: Number(e.target.value) })}
                            className="text-xs bg-gray-800 border border-gray-700 rounded px-1.5 py-0.5 text-gray-400">
                            <option value={30}>30 sec</option>
                            <option value={60}>1 min</option>
                            <option value={120}>2 min</option>
                            <option value={300}>5 min</option>
                          </select>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-gray-500" title="Total number of times this automation can trigger. After reaching the limit, it pauses automatically. 0 = unlimited.">Limit:</span>
                          <select value={rule.max_iterations || 0} onChange={e => updatePromptRule(rule.id, { max_iterations: Number(e.target.value) })}
                            className="text-xs bg-gray-800 border border-gray-700 rounded px-1.5 py-0.5 text-gray-400">
                            <option value={0}>No limit</option>
                            <option value={1}>1 time</option>
                            <option value={5}>5 times</option>
                            <option value={10}>10 times</option>
                            <option value={50}>50 times</option>
                            <option value={100}>100 times</option>
                          </select>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-gray-500" title="Maximum time this automation can run, including waiting for email replies. After this time, the automation is automatically stopped.">Runtime:</span>
                          <select
                            value={(rule.trigger_filter?.max_execution_hours) || 168}
                            onChange={e => {
                              const hours = Number(e.target.value);
                              const newTf = { ...(rule.trigger_filter || {}), max_execution_hours: hours };
                              updatePromptRule(rule.id, { trigger_filter: newTf });
                              setPromptRulesList(prev => prev.map(r => r.id === rule.id ? { ...r, trigger_filter: newTf } : r));
                            }}
                            className="text-xs bg-gray-800 border border-gray-700 rounded px-1.5 py-0.5 text-gray-400">
                            <option value={1}>1 hour</option>
                            <option value={6}>6 hours</option>
                            <option value={24}>1 day</option>
                            <option value={72}>3 days</option>
                            <option value={168}>7 days</option>
                          </select>
                        </div>
                        {rule.last_triggered && (
                          <span className="text-xs text-gray-600" title={rule.last_triggered}>
                            Last: {new Date(rule.last_triggered).toLocaleString(undefined, {
                              month: 'short', day: 'numeric',
                              hour: '2-digit', minute: '2-digit',
                            })}
                          </span>
                        )}
                        {rule.created_at && (
                          <span className="text-xs text-gray-600" title={rule.created_at}>
                            Created: {new Date(rule.created_at).toLocaleString(undefined, {
                              month: 'short', day: 'numeric',
                            })}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => deleteRule(rule.id)}
                      className="text-xs text-gray-500 hover:text-red-400 transition-colors px-2 py-1"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            )}

            {promptRulesList.length === 0 && (
              <p className="text-xs text-gray-600 text-center py-4">No automation rules yet. Create one above.</p>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
