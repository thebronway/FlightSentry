'use client';

import { Settings } from '@/types';
import type { NotificationChannel } from '@/services/notifications/types';
import { getCurrencySymbol } from '@/utils/format';
import { withAlertChoice, withAllAlertChoices } from '@/utils/notificationChoices';
import SettingsIntroBanner from './shared/SettingsIntroBanner';
import AlertThresholdsCard from './notifications/AlertThresholdsCard';
import AlertChoices from './notifications/AlertChoices';
import WebhookChannelCard from './notifications/WebhookChannelCard';
import SmtpChannelCard from './notifications/SmtpChannelCard';

interface Props {
  settings: Settings;
  onChange: (settings: Settings) => void;
  testingChannel: string | null;
  onTestChannel: (channelKey: 'discord' | 'slack' | 'generic' | 'smtp') => Promise<void>;
  onAutoSave?: (
    updatedSettings: Settings,
    statusKey: string,
    pillMessage?: string,
    toastMessage?: string
  ) => Promise<void>;
}

export default function NotificationsTab({
  settings,
  onChange,
  testingChannel,
  onTestChannel,
  onAutoSave,
}: Props) {
  const symbol = getCurrencySymbol(settings.currency);

  const saveAlertChoices = (channel: NotificationChannel, notificationChoices: string, message: string) => {
    const updated = { ...settings, notificationChoices };
    onChange(updated);
    onAutoSave?.(updated, channel, undefined, message);
  };

  const renderAlertChoices = (channel: NotificationChannel, channelName: string) => (
    <AlertChoices
      channel={channel}
      choices={settings.notificationChoices}
      onToggle={(alertType, on) =>
        saveAlertChoices(
          channel,
          withAlertChoice(settings.notificationChoices, channel, alertType.key, on),
          `${channelName}: ${alertType.label} turned ${on ? 'on' : 'off'}`
        )
      }
      onToggleAll={on =>
        saveAlertChoices(
          channel,
          withAllAlertChoices(settings.notificationChoices, channel, on),
          `${channelName}: all alerts turned ${on ? 'on' : 'off'}`
        )
      }
    />
  );

  return (
    <div className="space-y-6 pt-2">
      <SettingsIntroBanner
        title="Global Alert & Notification Defaults"
        description="Configure notification channels, baseline price drop thresholds, and price surge defaults. Tracked flights inherit these thresholds unless custom overrides are defined on a specific flight."
      />

      <AlertThresholdsCard
        notificationsEnabled={settings.notificationsEnabled === 1}
        currency={settings.currency}
        minDropDollar={settings.minDropDollar}
        minDropPercent={settings.minDropPercent}
        minIncreaseDollar={settings.minIncreaseDollar ?? 50}
        minIncreasePercent={settings.minIncreasePercent ?? 10}
        onToggleGlobalNotifications={checked => {
          const val: 0 | 1 = checked ? 1 : 0;
          const updated = { ...settings, notificationsEnabled: val };
          onChange(updated);
          if (onAutoSave) {
            onAutoSave(updated, 'notifications', undefined, `Global notifications ${val ? 'enabled' : 'disabled'}`);
          }
        }}
        onMinDropDollarChange={val => onChange({ ...settings, minDropDollar: val })}
        onMinDropDollarBlur={() => {
          const updated = { ...settings, minDropPercent: 0 };
          onChange(updated);
          if (onAutoSave) {
            onAutoSave(updated, 'thresholds', undefined, `Minimum price drop threshold (${symbol}) updated`);
          }
        }}
        onMinDropPercentChange={val => onChange({ ...settings, minDropPercent: val })}
        onMinDropPercentBlur={() => {
          const updated = { ...settings, minDropDollar: 0 };
          onChange(updated);
          if (onAutoSave) {
            onAutoSave(updated, 'thresholds', undefined, 'Minimum price drop percentage updated');
          }
        }}
        onDropThresholdModeSave={(dollar, percent) => {
          const updated = { ...settings, minDropDollar: dollar, minDropPercent: percent };
          onChange(updated);
          if (onAutoSave) {
            onAutoSave(updated, 'thresholds', undefined, 'Price drop threshold unit updated');
          }
        }}
        onMinIncreaseDollarChange={val => onChange({ ...settings, minIncreaseDollar: val })}
        onMinIncreaseDollarBlur={() => {
          const updated = { ...settings, minIncreasePercent: 0 };
          onChange(updated);
          if (onAutoSave) {
            onAutoSave(updated, 'thresholds', undefined, `Minimum price surge threshold (${symbol}) updated`);
          }
        }}
        onMinIncreasePercentChange={val => onChange({ ...settings, minIncreasePercent: val })}
        onMinIncreasePercentBlur={() => {
          const updated = { ...settings, minIncreaseDollar: 0 };
          onChange(updated);
          if (onAutoSave) {
            onAutoSave(updated, 'thresholds', undefined, 'Minimum price surge percentage updated');
          }
        }}
        onIncreaseThresholdModeSave={(dollar, percent) => {
          const updated = { ...settings, minIncreaseDollar: dollar, minIncreasePercent: percent };
          onChange(updated);
          if (onAutoSave) {
            onAutoSave(updated, 'thresholds', undefined, 'Price surge threshold unit updated');
          }
        }}
      />

      <div className="pt-2">
        <h3 className="text-sm font-bold text-slate-200 mb-1">Notification Channels</h3>
        <p className="text-xs text-gunmetal-muted mb-4">
          Choose which alerts each channel receives. Turning a channel off keeps its details saved.
        </p>

        <label className="min-h-[44px] sm:min-h-0 flex items-start gap-2.5 mb-4 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={settings.recoveryAlertsEnabled === 1}
            onChange={e => {
              const val: 0 | 1 = e.target.checked ? 1 : 0;
              const updated = { ...settings, recoveryAlertsEnabled: val };
              onChange(updated);
              onAutoSave?.(updated, 'notifications', undefined, `Recovery messages turned ${val ? 'on' : 'off'}`);
            }}
            className="w-4 h-4 mt-0.5 flex-shrink-0 accent-slate-500 rounded cursor-pointer"
          />
          <span className="min-w-0">
            <span className="block text-sm text-slate-200">Tell me when OpenFareScraper recovers</span>
            <span className="block text-xs text-gunmetal-muted">
              Sends one message to the channels that received the problem alert.
            </span>
          </span>
        </label>

        <div className="space-y-4">
          <WebhookChannelCard
            title="Discord Webhook"
            inputLabel="Webhook URL"
            placeholder="https://discord.com/api/webhooks/..."
            maskedUrl={settings.maskedDiscordWebhookUrl}
            hasUrl={Boolean(settings.hasDiscordWebhookUrl)}
            enabled={settings.discordEnabled === 1}
            url={settings.discordWebhookUrl || ''}
            testing={testingChannel === 'discord'}
            onToggleEnabled={checked => {
              const val: 0 | 1 = checked ? 1 : 0;
              const updated = { ...settings, discordEnabled: val };
              onChange(updated);
              if (onAutoSave) {
                onAutoSave(updated, 'discord', undefined, `Discord channel ${val ? 'enabled' : 'disabled'}`);
              }
            }}
            onUrlChange={val => onChange({ ...settings, discordWebhookUrl: val })}
            onUrlBlur={val => {
              if (onAutoSave && val.trim()) {
                onAutoSave(
                  { ...settings, discordWebhookUrl: val },
                  'discord',
                  undefined,
                  'Discord webhook URL saved'
                );
              }
            }}
            onUrlClear={() => {
              if (onAutoSave) {
                onAutoSave(
                  { ...settings, discordWebhookUrl: null },
                  'discord',
                  undefined,
                  'Discord webhook URL cleared'
                );
              }
            }}
            onTest={() => onTestChannel('discord')}
          >
            {settings.discordEnabled === 1 && renderAlertChoices('discord', 'Discord')}
          </WebhookChannelCard>

          <WebhookChannelCard
            title="Slack Webhook"
            inputLabel="Webhook URL"
            placeholder="https://hooks.slack.com/services/..."
            maskedUrl={settings.maskedSlackWebhookUrl}
            hasUrl={Boolean(settings.hasSlackWebhookUrl)}
            enabled={settings.slackEnabled === 1}
            url={settings.slackWebhookUrl || ''}
            testing={testingChannel === 'slack'}
            onToggleEnabled={checked => {
              const val: 0 | 1 = checked ? 1 : 0;
              const updated = { ...settings, slackEnabled: val };
              onChange(updated);
              if (onAutoSave) {
                onAutoSave(updated, 'slack', undefined, `Slack channel ${val ? 'enabled' : 'disabled'}`);
              }
            }}
            onUrlChange={val => onChange({ ...settings, slackWebhookUrl: val })}
            onUrlBlur={val => {
              if (onAutoSave && val.trim()) {
                onAutoSave(
                  { ...settings, slackWebhookUrl: val },
                  'slack',
                  undefined,
                  'Slack webhook URL saved'
                );
              }
            }}
            onUrlClear={() => {
              if (onAutoSave) {
                onAutoSave(
                  { ...settings, slackWebhookUrl: null },
                  'slack',
                  undefined,
                  'Slack webhook URL cleared'
                );
              }
            }}
            onTest={() => onTestChannel('slack')}
          >
            {settings.slackEnabled === 1 && renderAlertChoices('slack', 'Slack')}
          </WebhookChannelCard>

          <WebhookChannelCard
            title="Generic Webhook (Custom / Apprise / Automation)"
            inputLabel="Webhook Endpoint URL"
            placeholder="https://webhook.site/... or https://apprise.local/notify/..."
            maskedUrl={settings.maskedGenericWebhookUrl}
            hasUrl={Boolean(settings.hasGenericWebhookUrl)}
            enabled={settings.genericWebhookEnabled === 1}
            url={settings.genericWebhookUrl || ''}
            testing={testingChannel === 'generic'}
            onToggleEnabled={checked => {
              const val: 0 | 1 = checked ? 1 : 0;
              const updated = { ...settings, genericWebhookEnabled: val };
              onChange(updated);
              if (onAutoSave) {
                onAutoSave(updated, 'generic', undefined, `Generic webhook channel ${val ? 'enabled' : 'disabled'}`);
              }
            }}
            onUrlChange={val =>
              onChange({ ...settings, genericWebhookUrl: val })
            }
            onUrlBlur={val => {
              if (onAutoSave && val.trim()) {
                onAutoSave(
                  { ...settings, genericWebhookUrl: val },
                  'generic',
                  undefined,
                  'Generic webhook URL saved'
                );
              }
            }}
            onUrlClear={() => {
              if (onAutoSave) {
                onAutoSave(
                  { ...settings, genericWebhookUrl: null },
                  'generic',
                  undefined,
                  'Generic webhook URL cleared'
                );
              }
            }}
            onTest={() => onTestChannel('generic')}
          >
            {settings.genericWebhookEnabled === 1 && renderAlertChoices('generic', 'Webhook')}
          </WebhookChannelCard>

          <SmtpChannelCard
            enabled={settings.smtpEnabled === 1}
            host={settings.smtpHost || ''}
            port={settings.smtpPort}
            user={settings.smtpUser || ''}
            pass={settings.smtpPass || ''}
            hasPass={Boolean(settings.hasSmtpPass)}
            from={settings.smtpFrom || ''}
            to={settings.smtpTo || ''}
            testing={testingChannel === 'smtp'}
            onToggleEnabled={checked => {
              const val: 0 | 1 = checked ? 1 : 0;
              const updated = { ...settings, smtpEnabled: val };
              onChange(updated);
              if (onAutoSave) {
                onAutoSave(updated, 'smtp', undefined, `SMTP email channel ${val ? 'enabled' : 'disabled'}`);
              }
            }}
            onApplyPreset={(presetHost, presetPort, providerName) => {
              const updated = {
                ...settings,
                smtpHost: presetHost || settings.smtpHost,
                smtpPort: presetPort,
              };
              onChange(updated);
              if (onAutoSave) {
                onAutoSave(
                  updated,
                  'smtp',
                  undefined,
                  presetHost
                    ? `Applied ${providerName} SMTP settings (${presetHost}:${presetPort})`
                    : `Set SMTP port to ${presetPort}`
                );
              }
            }}
            onFieldChange={(field, value) => {
              onChange({ ...settings, [field]: value });
            }}
            onFieldBlur={toastMessage => {
              if (onAutoSave) onAutoSave(settings, 'smtp', undefined, toastMessage);
            }}
            onClearPass={() => {
              if (onAutoSave) {
                onAutoSave(
                  { ...settings, smtpPass: null },
                  'smtp',
                  undefined,
                  'SMTP password cleared'
                );
              }
            }}
            onTest={() => onTestChannel('smtp')}
          >
            {settings.smtpEnabled === 1 && renderAlertChoices('smtp', 'Email')}
          </SmtpChannelCard>
        </div>
      </div>
    </div>
  );
}