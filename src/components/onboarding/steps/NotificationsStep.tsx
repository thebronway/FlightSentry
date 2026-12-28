'use client';

import { useState } from 'react';
import AlertThresholdsCard from '@/components/settings/notifications/AlertThresholdsCard';
import WebhookChannelCard from '@/components/settings/notifications/WebhookChannelCard';
import SmtpChannelCard from '@/components/settings/notifications/SmtpChannelCard';
import { OnboardingStepProps } from '../types';

type ChannelKey = 'discord' | 'slack' | 'generic' | 'smtp';

interface NotificationsStepProps extends OnboardingStepProps {
  onNotify?: (message: string, type?: 'success' | 'error') => void;
}

export default function NotificationsStep({
  settings,
  onChange,
  onNotify,
}: NotificationsStepProps) {
  const [testingChannel, setTestingChannel] = useState<ChannelKey | null>(null);

  const handleTestChannel = async (channel: ChannelKey) => {
    if (testingChannel) return;
    setTestingChannel(channel);

    try {
      const res = await fetch('/api/settings/test-notification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...settings, channel }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onNotify?.(`Test alert delivered via ${channel.toUpperCase()}`, 'success');
      } else {
        onNotify?.(`Notification test failed: ${data.error || 'Check credentials'}`, 'error');
      }
    } catch (err: any) {
      onNotify?.(`Network error during test: ${err?.message || 'Network error'}`, 'error');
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
            Enable one or more channels below and send a test alert, or skip to set them up in Settings later. You can also choose which alerts each channel receives there.
          </p>
        </div>

        <WebhookChannelCard
          title="Discord Webhook"
          inputLabel="Webhook URL"
          placeholder="https://discord.com/api/webhooks/..."
          maskedUrl={settings.maskedDiscordWebhookUrl}
          hasUrl={Boolean(settings.hasDiscordWebhookUrl)}
          enabled={settings.discordEnabled === 1}
          url={settings.discordWebhookUrl || ''}
          testing={testingChannel === 'discord'}
          onToggleEnabled={(checked) =>
            onChange({ ...settings, discordEnabled: checked ? 1 : 0 })
          }
          onUrlChange={(val) => onChange({ ...settings, discordWebhookUrl: val })}
          onUrlBlur={(val) => onChange({ ...settings, discordWebhookUrl: val })}
          onUrlClear={() =>
            onChange({
              ...settings,
              discordWebhookUrl: null,
              hasDiscordWebhookUrl: false,
              maskedDiscordWebhookUrl: '',
            })
          }
          onTest={() => void handleTestChannel('discord')}
        />

        <WebhookChannelCard
          title="Slack Webhook"
          inputLabel="Webhook URL"
          placeholder="https://hooks.slack.com/services/..."
          maskedUrl={settings.maskedSlackWebhookUrl}
          hasUrl={Boolean(settings.hasSlackWebhookUrl)}
          enabled={settings.slackEnabled === 1}
          url={settings.slackWebhookUrl || ''}
          testing={testingChannel === 'slack'}
          onToggleEnabled={(checked) =>
            onChange({ ...settings, slackEnabled: checked ? 1 : 0 })
          }
          onUrlChange={(val) => onChange({ ...settings, slackWebhookUrl: val })}
          onUrlBlur={(val) => onChange({ ...settings, slackWebhookUrl: val })}
          onUrlClear={() =>
            onChange({
              ...settings,
              slackWebhookUrl: null,
              hasSlackWebhookUrl: false,
              maskedSlackWebhookUrl: '',
            })
          }
          onTest={() => void handleTestChannel('slack')}
        />

        <WebhookChannelCard
          title="Generic Webhook (Custom / Apprise / Automation)"
          inputLabel="Webhook Endpoint URL"
          placeholder="https://webhook.site/... or https://apprise.local/notify/..."
          maskedUrl={settings.maskedGenericWebhookUrl}
          hasUrl={Boolean(settings.hasGenericWebhookUrl)}
          enabled={settings.genericWebhookEnabled === 1}
          url={settings.genericWebhookUrl || ''}
          testing={testingChannel === 'generic'}
          onToggleEnabled={(checked) =>
            onChange({ ...settings, genericWebhookEnabled: checked ? 1 : 0 })
          }
          onUrlChange={(val) =>
            onChange({ ...settings, genericWebhookUrl: val })
          }
          onUrlBlur={(val) =>
            onChange({ ...settings, genericWebhookUrl: val })
          }
          onUrlClear={() =>
            onChange({
              ...settings,
              genericWebhookUrl: null,
              hasGenericWebhookUrl: false,
              maskedGenericWebhookUrl: '',
            })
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
          onClearPass={() => onChange({ ...settings, smtpPass: null, hasSmtpPass: false })}
          onTest={() => void handleTestChannel('smtp')}
        />
      </div>
    </div>
  );
}