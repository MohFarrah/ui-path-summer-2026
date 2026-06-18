import { conditionString } from '../ruleEngine';
import type { AlertRule } from '../types';

interface RuleListProps {
  rules: AlertRule[];
  onToggle: (id: string) => void;
  onEdit: (rule: AlertRule) => void;
  onDelete: (id: string) => void;
}

// Lists saved rules with enable/disable, edit, and delete actions.
export function RuleList({ rules, onToggle, onEdit, onDelete }: RuleListProps) {
  return (
    <section className="panel">
      <div className="panel-header">
        <span className="panel-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 6h11" />
            <path d="M9 12h11" />
            <path d="M9 18h11" />
            <path d="M4 6h.01" />
            <path d="M4 12h.01" />
            <path d="M4 18h.01" />
          </svg>
        </span>
        <h2 className="panel-title">Rules</h2>
        <span className="panel-count">{rules.length}</span>
      </div>
      {rules.length === 0 ? (
        <div className="empty">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 6h11" />
            <path d="M9 12h11" />
            <path d="M9 18h11" />
            <path d="M4 6h.01" />
            <path d="M4 12h.01" />
            <path d="M4 18h.01" />
          </svg>
          <span className="empty-title">No rules yet</span>
          <span className="empty-sub">
            Add a rule above to start watching the stream for thresholds you care
            about.
          </span>
        </div>
      ) : (
        <ul className="rule-list">
          {rules.map((rule) => (
            <li key={rule.id} className={rule.enabled ? '' : 'disabled'}>
              <div className="rule-head">
                <span className="rule-name">{rule.name}</span>
                <div className="rule-actions">
                  <button
                    type="button"
                    className="secondary small icon-btn"
                    onClick={() => onEdit(rule)}
                    title="Edit rule"
                    aria-label={`Edit ${rule.name}`}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 20h9" />
                      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="secondary small icon-btn danger-btn"
                    onClick={() => onDelete(rule.id)}
                    title="Delete rule"
                    aria-label={`Delete ${rule.name}`}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M3 6h18" />
                      <path d="M8 6V4h8v2" />
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                    </svg>
                  </button>
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={() => onToggle(rule.id)}
                    />
                    {rule.enabled ? 'On' : 'Off'}
                  </label>
                </div>
              </div>
              <div className="rule-meta">
                <code>{conditionString(rule)}</code>
                {rule.severity && (
                  <span className={`severity-badge severity-${rule.severity}`}>
                    {rule.severity}
                  </span>
                )}
                <span className="chip">
                  <span className="chip-key">source&nbsp;</span>
                  {rule.source ?? 'any'}
                </span>
                <span className="chip">
                  <span className="chip-key">cooldown&nbsp;</span>
                  {rule.cooldownSeconds}s
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
