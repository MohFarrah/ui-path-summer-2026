import { useState } from 'react';
import { AlertList } from './components/AlertList';
import { ChannelPanel } from './components/ChannelPanel';
import { ConnectionPanel } from './components/ConnectionPanel';
import { EventLog } from './components/EventLog';
import { MetricChart } from './components/MetricChart';
import { NotificationLog } from './components/NotificationLog';
import { RuleForm } from './components/RuleForm';
import { RuleList } from './components/RuleList';
import { useAlertSystem } from './useAlertSystem';
import type { AlertRule } from './types';

// Top-level layout. Everything comes from the useAlertSystem hook below; the
// panels just render that state and call back into it.
export default function App() {
  const {
    rules,
    alerts,
    events,
    status,
    lastError,
    defaultUrl,
    notificationLog,
    channelSettings,
    browserNotificationPermission,
    connect,
    connectDemo,
    disconnect,
    streamMode,
    addRule,
    addRules,
    updateRule,
    deleteRule,
    toggleRule,
    exportRules,
    clearAlerts,
    acknowledgeAlert,
    acknowledgeAllAlerts,
    toggleChannel,
    requestBrowserNotifications,
    clearNotificationLog,
  } = useAlertSystem();

  const [editingRule, setEditingRule] = useState<AlertRule | null>(null);
  const [chartMetric, setChartMetric] = useState('');

  const handleEdit = (rule: AlertRule) => {
    setEditingRule(rule);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = (id: string) => {
    if (editingRule?.id === id) setEditingRule(null);
    deleteRule(id);
  };

  const effectiveChartMetric =
    chartMetric && events.some((e) => e.event?.metric === chartMetric)
      ? chartMetric
      : events.find((e) => e.valid && e.event)?.event?.metric ?? '';

  return (
    <div className="app">
      <header className="masthead">
        <p className="eyebrow">
          <span className="spark" aria-hidden="true" />
          Real-Time Alert Console
        </p>
        <h1>
          Catch every <span className="accent">signal</span> the moment it fires.
        </h1>
        <p className="subtitle">
          Connect to a live metric stream, set the thresholds that matter, and
          let each rule keep its own cooldown so you see incidents, not noise.
        </p>
      </header>

      <main className="console">
        <div className="col col-left">
          <ConnectionPanel
            status={status}
            lastError={lastError}
            defaultUrl={defaultUrl}
            streamMode={streamMode}
            onConnect={connect}
            onConnectDemo={connectDemo}
            onDisconnect={disconnect}
          />
          <ChannelPanel
            channelSettings={channelSettings}
            browserNotificationPermission={browserNotificationPermission}
            onToggleChannel={toggleChannel}
            onRequestBrowserNotifications={requestBrowserNotifications}
          />
          <RuleForm
            onAddRule={addRule}
            onAddRules={addRules}
            onUpdateRule={updateRule}
            onExportRules={exportRules}
            editingRule={editingRule}
            onCancelEdit={() => setEditingRule(null)}
          />
          <RuleList
            rules={rules}
            onToggle={toggleRule}
            onEdit={handleEdit}
            onDelete={handleDelete}
          />
        </div>

        <div className="col col-right">
          <AlertList
            alerts={alerts}
            onClear={clearAlerts}
            onAcknowledge={acknowledgeAlert}
            onAcknowledgeAll={acknowledgeAllAlerts}
          />
          <MetricChart
            events={events}
            selectedMetric={effectiveChartMetric}
            onMetricChange={setChartMetric}
          />
          <EventLog events={events} />
          <NotificationLog entries={notificationLog} onClear={clearNotificationLog} />
        </div>
      </main>
    </div>
  );
}
