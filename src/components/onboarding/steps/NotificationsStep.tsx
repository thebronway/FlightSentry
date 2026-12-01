'use client';

import { useState } from 'react';
import AlertThresholdsCard from '@/components/settings/notifications/AlertThresholdsCard';
import WebhookChannelCard from '@/components/settings/notifications/WebhookChannelCard';
import SmtpChannelCard from '@/components/settings/notifications/SmtpChannelCard';
import { OnboardingStepProps } from '../types';

type ChannelKey = 'discord' | 'slack' | 'generic' | 'smtp';

export default function NotificationsStep({ settings, onChange }: OnboardingStepProps) {
  const [testingChannel, setTestingChannel] = useState<ChannelKey | null>(null);
  const [channelStatus, setChannelStatus] = useState<
    Record<string, { type: 'success' | 'error'; message: string } | null>
  >({});

  const handleTestChannel = async (channel: ChannelKey) => {
    if (testingChannel) return;
    setTestingChannel(channel);
    setChannelStatus((prev) => ({ ...prev, [channel]: null }));

    try {
      const res = await fetch('/api/settings/test-notification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...settings, channel }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setChannelStatus((prev) => ({
          ...prev,
          [channel]: { type: 'success', message: 'Test alert delivered!' },
        }));
      } else {
        setChannelStatus((prev) => ({
          ...prev,
          [channel]: { type: 'error', message: data.error || 'Delivery failed.' },
        }));
      }
    } catch (err: any) {
      setChannelStatus((prev) => ({
        ...prev,
        [channel]: { type: 'error', message: err?.message || 'Network error during test.' },
      }));
    } finally {
      setTestingChannel(null);
    }
  };

  return (
    <div className="space-y-4">
      <AlertThresholdsCard
        notificationsEnabled={settings.notificationsEnabled === 1}
        currency={settings.currency}
        minDropDollar={settings.minDropDollar}
        minDropPercent={settings.minDropPercent}
        minIncreaseDollar={settings.minIncreaseDollar ?? 50}
        minIncreasePercent={settings.minIncreasePercent ?? 10}
        onToggleGlobalNotifications={(checked) =>
          onChange({ ...settings, notificationsEnabled: checked ? 1 : 0 })
        }
        onMinDropDollarChange={(val) =>
          onChange({ ...settings, minDropDollar: val, minDropPercent: 0 })
        }
        onMinDropDollarBlur={() => {}}
        onMinDropPercentChange={(val) =>
          onChange({ ...settings, minDropPercent: val, minDropDollar: 0 })
        }
        onMinDropPercentBlur={() => {}}
        onDropThresholdModeSave={(dollar, percent) =>
          onChange({ ...settings, minDropDollar: dollar, minDropPercent: percent })
        }
        onMinIncreaseDollarChange={(val) =>
          onChange({ ...settings, minIncreaseDollar: val, minIncreasePercent: 0 })
        }
        onMinIncreaseDollarBlur={() => {}}
        onMinIncreasePercentChange={(val) =>
          onChange({ ...settings, minIncreasePercent: val, minIncreaseDollar: 0 })
        }
        onMinIncreasePercentBlur={() => {}}
        onIncreaseThresholdModeSave={(dollar, percent) =>
          onChange({ ...settings, minIncreaseDollar: dollar, minIncreasePercent: percent })
        }
      />

      <div className="space-y-3">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Notification Delivery Channels (Optional)
          </h4>
          <p className="text-xs text-gunmetal-muted mt-0.5">
            Enable one or more channels below and send a test alert, or skip to set them up in Settings later.
          </p>
        </div>

        <WebhookChannelCard
          title="Discord Webhook"
          inputLabel="Webhook URL"
          placeholder={
            settings.maskedDiscordWebhookUrl || 'https://discord.com/api/webhooks/...'
          }
          enabled={settings.discordEnabled === 1}
          url={settings.discordWebhookUrl || ''}
          testing={testingChannel === 'discord'}
          status={channelStatus.discord}
          onToggleEnabled={(checked) =>
            onChange({ ...settings, discordEnabled: checked ? 1 : 0 })
          }
          onUrlChange={(val) => onChange({ ...settings, discordWebhookUrl: val })}
          onUrlBlur={(val) => onChange({ ...settings, discordWebhookUrl: val })}
          onTest={() => void handleTestChannel('discord')}
        />

        <WebhookChannelCard
          title="Slack Webhook"
          inputLabel="Webhook URL"
          placeholder={
            settings.maskedSlackWebhookUrl || 'https://hooks.slack.com/services/...'
          }
          enabled={settings.slackEnabled === 1}
          url={settings.slackWebhookUrl || ''}
          testing={testingChannel === 'slack'}
          status={channelStatus.slack}
          onToggleEnabled={(checked) =>
            onChange({ ...settings, slackEnabled: checked ? 1 : 0 })
          }
          onUrlChange={(val) => onChange({ ...settings, slackWebhookUrl: val })}
          onUrlBlur={(val) => onChange({ ...settings, slackWebhookUrl: val })}
          onTest={() => void handleTestChannel('slack')}
        />

        <WebhookChannelCard
          title="Generic Webhook (Custom / Apprise / Automation)"
          inputLabel="Webhook Endpoint URL"
          placeholder={
            settings.maskedGenericWebhookUrl ||
            'https://webhook.site/... or https://apprise.local/notify/...'
          }
          enabled={settings.genericWebhookEnabled === 1}
          url={settings.genericWebhookUrl || settings.appriseUrl || ''}
          testing={testingChannel === 'generic'}
          status={channelStatus.generic}
          onToggleEnabled={(checked) =>
            onChange({ ...settings, genericWebhookEnabled: checked ? 1 : 0 })
          }
          onUrlChange={(val) =>
            onChange({ ...settings, genericWebhookUrl: val, appriseUrl: val })
          }
          onUrlBlur={(val) =>
            onChange({ ...settings, genericWebhookUrl: val, appriseUrl: val })
          }
          onTest={() => void handleTestChannel('generic')}
        />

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
          status={channelStatus.smtp}
          onToggleEnabled={(checked) =>
            onChange({ ...settings, smtpEnabled: checked ? 1 : 0 })
          }
          onApplyPreset={(presetHost, presetPort) =>
            onChange({
              ...settings,
              smtpHost: presetHost || settings.smtpHost,
              smtpPort: presetPort,
            })
          }
          onFieldChange={(field, value) => onChange({ ...settings, [field]: value })}
          onFieldBlur={() => {}}
          onTest={() => void handleTestChannel('smtp')}
        />
      </div>
    </div>
  );
}