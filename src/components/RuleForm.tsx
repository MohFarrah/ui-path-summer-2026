import { useEffect, useState } from 'react';
import type { NewRuleInput } from '../useAlertSystem';
import type { AlertRule, AlertSeverity, Operator, WindowOperator } from '../types';

interface RuleFormProps {
  onAddRule: (rule: NewRuleInput) => void;
  onAddRules: (rules: NewRuleInput[]) => void;
  onUpdateRule: (id: string, changes: Partial<NewRuleInput>) => void;
  onExportRules: () => string;
  editingRule: AlertRule | null;
  onCancelEdit: () => void;
}

const OPERATORS: Operator[] = ['>', '>=', '<', '<=', '='];
const SEVERITIES: AlertSeverity[] = ['low', 'medium', 'high', 'critical'];
const WINDOW_OPERATORS: WindowOperator[] = ['count', 'sum', 'avg', 'max'];

const EMPTY_FORM = {
  name: '',
  source: '',
  metric: '',
  operator: '>' as Operator,
  threshold: '',
  cooldownSeconds: '60',
  enabled: true,
  severity: '' as AlertSeverity | '',
  useWindow: false,
  windowSeconds: '300',
  windowOperator: 'count' as WindowOperator,
};

// Add or edit rules via form, import JSON, or export existing rules.
export function RuleForm({
  onAddRule,
  onAddRules,
  onUpdateRule,
  onExportRules,
  editingRule,
  onCancelEdit,
}: RuleFormProps) {
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [formError, setFormError] = useState<string | null>(null);
  const [exportOk, setExportOk] = useState<string | null>(null);

  const [jsonText, setJsonText] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [jsonOk, setJsonOk] = useState<string | null>(null);

  const isEditing = editingRule !== null;

  useEffect(() => {
    if (editingRule) {
      setForm({
        name: editingRule.name,
        source: editingRule.source ?? '',
        metric: editingRule.metric,
        operator: editingRule.operator,
        threshold: String(editingRule.threshold),
        cooldownSeconds: String(editingRule.cooldownSeconds),
        enabled: editingRule.enabled,
        severity: editingRule.severity ?? '',
        useWindow: Boolean(editingRule.windowSeconds && editingRule.windowOperator),
        windowSeconds: String(editingRule.windowSeconds ?? 300),
        windowOperator: editingRule.windowOperator ?? 'count',
      });
      setFormError(null);
    } else {
      setForm({ ...EMPTY_FORM });
    }
  }, [editingRule]);

  const buildRuleInput = (): NewRuleInput | string => {
    if (!form.name.trim()) return 'Name is required.';
    if (!form.metric.trim()) return 'Metric is required.';

    const threshold = Number(form.threshold);
    if (form.threshold === '' || !Number.isFinite(threshold)) {
      return 'Threshold must be a number.';
    }
    const cooldownSeconds = Number(form.cooldownSeconds);
    if (!Number.isFinite(cooldownSeconds) || cooldownSeconds < 0) {
      return 'Cooldown must be a non-negative number.';
    }

    const rule: NewRuleInput = {
      name: form.name.trim(),
      source: form.source.trim() || undefined,
      metric: form.metric.trim(),
      operator: form.operator,
      threshold,
      cooldownSeconds,
      enabled: form.enabled,
      severity: form.severity || undefined,
    };

    if (form.useWindow) {
      const windowSeconds = Number(form.windowSeconds);
      if (!Number.isFinite(windowSeconds) || windowSeconds <= 0) {
        return 'Window seconds must be a positive number.';
      }
      rule.windowSeconds = windowSeconds;
      rule.windowOperator = form.windowOperator;
    }

    return rule;
  };

  const submitForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const result = buildRuleInput();
    if (typeof result === 'string') return setFormError(result);

    if (isEditing && editingRule) {
      onUpdateRule(editingRule.id, result);
      onCancelEdit();
    } else {
      onAddRule(result);
      setForm({ ...EMPTY_FORM });
    }
  };

  const importJson = () => {
    setJsonError(null);
    setJsonOk(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      setJsonError('Invalid JSON.');
      return;
    }

    const list = Array.isArray(parsed) ? parsed : [parsed];
    const rules: NewRuleInput[] = [];
    for (const item of list) {
      const validated = validateRuleObject(item);
      if (typeof validated === 'string') {
        setJsonError(validated);
        return;
      }
      rules.push(validated);
    }

    onAddRules(rules);
    setJsonText('');
    setJsonOk(`Imported ${rules.length} rule${rules.length === 1 ? '' : 's'}.`);
  };

  const exportRules = async () => {
    setExportOk(null);
    const json = onExportRules();
    try {
      await navigator.clipboard.writeText(json);
      setExportOk('Rules copied to clipboard.');
    } catch {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'alert-rules.json';
      a.click();
      URL.revokeObjectURL(url);
      setExportOk('Rules downloaded as alert-rules.json.');
    }
  };

  return (
    <section className="panel">
      <div className="panel-header">
        <span className="panel-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 5v14" />
            <path d="M5 12h14" />
          </svg>
        </span>
        <h2 className="panel-title">{isEditing ? 'Edit rule' : 'New rule'}</h2>
        {isEditing && (
          <button type="button" className="secondary small" onClick={onCancelEdit}>
            Cancel
          </button>
        )}
      </div>
      <form onSubmit={submitForm} className="rule-form">
        <div className="field">
          <label htmlFor="rule-name">Name</label>
          <input
            id="rule-name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="rule-source">Source · blank matches all</label>
          <input
            id="rule-source"
            value={form.source}
            onChange={(e) => setForm({ ...form, source: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="rule-metric">Metric</label>
          <input
            id="rule-metric"
            value={form.metric}
            onChange={(e) => setForm({ ...form, metric: e.target.value })}
          />
        </div>
        <div className="row">
          <div className="field">
            <label htmlFor="rule-operator">Operator</label>
            <select
              id="rule-operator"
              value={form.operator}
              onChange={(e) =>
                setForm({ ...form, operator: e.target.value as Operator })
              }
            >
              {OPERATORS.map((op) => (
                <option key={op} value={op}>
                  {op}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="rule-threshold">Threshold</label>
            <input
              id="rule-threshold"
              type="number"
              step="any"
              value={form.threshold}
              onChange={(e) => setForm({ ...form, threshold: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="rule-cooldown">Cooldown (s)</label>
            <input
              id="rule-cooldown"
              type="number"
              min="0"
              value={form.cooldownSeconds}
              onChange={(e) =>
                setForm({ ...form, cooldownSeconds: e.target.value })
              }
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="rule-severity">Severity (optional)</label>
          <select
            id="rule-severity"
            value={form.severity}
            onChange={(e) =>
              setForm({
                ...form,
                severity: e.target.value as AlertSeverity | '',
              })
            }
          >
            <option value="">None</option>
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <details className="advanced-section">
          <summary>Rolling window (advanced)</summary>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={form.useWindow}
              onChange={(e) => setForm({ ...form, useWindow: e.target.checked })}
            />
            Use rolling window condition
          </label>
          {form.useWindow && (
            <div className="row">
              <div className="field">
                <label htmlFor="rule-window-op">Window operator</label>
                <select
                  id="rule-window-op"
                  value={form.windowOperator}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      windowOperator: e.target.value as WindowOperator,
                    })
                  }
                >
                  {WINDOW_OPERATORS.map((op) => (
                    <option key={op} value={op}>
                      {op}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="rule-window-sec">Window (s)</label>
                <input
                  id="rule-window-sec"
                  type="number"
                  min="1"
                  value={form.windowSeconds}
                  onChange={(e) =>
                    setForm({ ...form, windowSeconds: e.target.value })
                  }
                />
              </div>
            </div>
          )}
          {form.useWindow && (
            <p className="hint">
              e.g. count &gt; 10 in 300s means more than 10 matching events in 5
              minutes.
            </p>
          )}
        </details>

        <label className="checkbox">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
          />
          Enabled
        </label>
        {formError && (
          <p className="notice error-text" role="alert">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v4" />
              <path d="M12 16h.01" />
            </svg>
            {formError}
          </p>
        )}
        <button type="submit">{isEditing ? 'Save changes' : 'Add rule'}</button>
      </form>

      <div className="json-import">
        <h3>Import / Export JSON</h3>
        <p className="hint">Paste a single rule object or an array of rules.</p>
        <textarea
          rows={5}
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
          placeholder='{"name":"High error rate","source":"checkout-api","metric":"error_rate","operator":">","threshold":5,"cooldownSeconds":60,"enabled":true}'
        />
        {jsonError && (
          <p className="notice error-text" role="alert">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v4" />
              <path d="M12 16h.01" />
            </svg>
            {jsonError}
          </p>
        )}
        {jsonOk && (
          <p className="notice ok-text" role="status">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 6 9 17l-5-5" />
            </svg>
            {jsonOk}
          </p>
        )}
        <div className="import-export-actions">
          <button type="button" className="secondary" onClick={importJson}>
            Import rules
          </button>
          <button type="button" className="secondary" onClick={exportRules}>
            Export rules
          </button>
        </div>
        {exportOk && (
          <p className="notice ok-text" role="status">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 6 9 17l-5-5" />
            </svg>
            {exportOk}
          </p>
        )}
      </div>
    </section>
  );
}

// Validates one parsed JSON object into a rule, or returns an error message
// describing the first problem it hit.
function validateRuleObject(item: unknown): NewRuleInput | string {
  if (typeof item !== 'object' || item === null) {
    return 'Each rule must be an object.';
  }
  const o = item as Record<string, unknown>;

  if (typeof o.name !== 'string' || o.name.trim() === '') {
    return 'Rule "name" is required.';
  }
  if (typeof o.metric !== 'string' || o.metric.trim() === '') {
    return 'Rule "metric" is required.';
  }
  const validOps: Operator[] = ['>', '>=', '<', '<=', '='];
  if (!validOps.includes(o.operator as Operator)) {
    return `Rule "operator" must be one of ${validOps.join(', ')}.`;
  }
  if (typeof o.threshold !== 'number' || !Number.isFinite(o.threshold)) {
    return 'Rule "threshold" must be a number.';
  }
  if (
    typeof o.cooldownSeconds !== 'number' ||
    !Number.isFinite(o.cooldownSeconds) ||
    o.cooldownSeconds < 0
  ) {
    return 'Rule "cooldownSeconds" must be a non-negative number.';
  }
  if (o.source !== undefined && typeof o.source !== 'string') {
    return 'Rule "source" must be a string when present.';
  }

  const validSeverities: AlertSeverity[] = ['low', 'medium', 'high', 'critical'];
  if (o.severity !== undefined && !validSeverities.includes(o.severity as AlertSeverity)) {
    return `Rule "severity" must be one of ${validSeverities.join(', ')}.`;
  }

  const validWindowOps: WindowOperator[] = ['count', 'sum', 'avg', 'max'];
  if (o.windowOperator !== undefined && !validWindowOps.includes(o.windowOperator as WindowOperator)) {
    return `Rule "windowOperator" must be one of ${validWindowOps.join(', ')}.`;
  }
  if (o.windowSeconds !== undefined) {
    if (typeof o.windowSeconds !== 'number' || o.windowSeconds <= 0) {
      return 'Rule "windowSeconds" must be a positive number.';
    }
  }

  const rule: NewRuleInput = {
    name: o.name.trim(),
    source:
      typeof o.source === 'string' && o.source.trim() !== ''
        ? o.source.trim()
        : undefined,
    metric: o.metric.trim(),
    operator: o.operator as Operator,
    threshold: o.threshold,
    cooldownSeconds: o.cooldownSeconds,
    enabled: o.enabled === undefined ? true : Boolean(o.enabled),
    severity:
      typeof o.severity === 'string'
        ? (o.severity as AlertSeverity)
        : undefined,
  };

  if (typeof o.windowSeconds === 'number') {
    rule.windowSeconds = o.windowSeconds;
    rule.windowOperator =
      typeof o.windowOperator === 'string'
        ? (o.windowOperator as WindowOperator)
        : 'count';
  }

  return rule;
}
