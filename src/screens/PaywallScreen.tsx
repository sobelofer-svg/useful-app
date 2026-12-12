import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { FormScreen } from '@/components/ui/Screen';
import { PRIVACY_POLICY_URL, TERMS_URL } from '@/config';
import { useEntitlements } from '@/features/entitlementsContext';
import { PAYWALL_REASON_TEXT, type PaywallReason } from '@/features/entitlements';
import {
  manageUrl,
  planLabel,
  planPriceLine,
  renewalText,
  statusText,
} from '@/features/subscriptionText';
import { openUrl } from '@/lib/openUrl';
import { useSaveGuard } from '@/lib/useSaveGuard';
import { radii, spacing, touchTarget, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const COMPARISON: { feature: string; free: string; paid: string }[] = [
  { feature: 'Log sessions and school contacts', free: 'Yes', paid: 'Yes' },
  { feature: 'Photos and attachments', free: 'Yes', paid: 'Yes' },
  { feature: 'On-screen report', free: 'Yes', paid: 'Yes' },
  { feature: 'Restore a backup file', free: 'Yes', paid: 'Yes' },
  { feature: 'Services', free: '1', paid: 'Unlimited' },
  { feature: 'PDF export', free: 'No', paid: 'Yes' },
  { feature: 'Meeting prep sheet (PDF)', free: 'No', paid: 'Yes' },
  { feature: 'Backup file export', free: 'No', paid: 'Yes' },
];

const isWebBuild = Platform.OS === 'web';

export function PaywallScreen({
  reason,
  onClose,
}: {
  reason?: PaywallReason;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const ent = useEntitlements();
  const buyGuard = useSaveGuard();
  const restoreGuard = useSaveGuard();
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (message && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  }, [message]);

  const { loadPlans } = ent;
  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  // Web preview with every feature unlocked: no Free/Paid comparison, nothing to buy.
  const webPreview = isWebBuild && ent.isPro;

  const plans = ent.plans.status === 'ready' ? ent.plans.plans : [];
  const plan = plans.find((p) => p.id === selected) ?? plans[0];

  const subscribe = async () => {
    if (!plan || !buyGuard.begin()) return;
    setMessage(null);
    try {
      const outcome = await ent.purchase(plan.id);
      if (outcome === 'purchased') return onClose();
      if (outcome === 'pending') {
        setMessage(
          'Your purchase is waiting for approval. The paid plan unlocks once it is approved.',
        );
      } else if (outcome === 'error') {
        setMessage('The purchase could not be completed. Please try again.');
      }
    } finally {
      buyGuard.release();
    }
  };

  const restore = async () => {
    if (!restoreGuard.begin()) return;
    setMessage(null);
    try {
      const outcome = await ent.restore();
      setMessage(
        outcome === 'restored'
          ? 'Your paid plan was restored.'
          : outcome === 'none'
            ? 'No earlier purchase was found for this account.'
            : 'Purchases could not be restored. Check your connection and try again.',
      );
    } finally {
      restoreGuard.release();
    }
  };

  const unavailableText =
    ent.mode === 'dev'
      ? 'Development mode: no RevenueCat key is set, so purchases are not available.'
      : ent.mode === 'unavailable'
        ? 'Purchases are not available in this version of the app.'
        : ent.plans.status === 'error' || (ent.plans.status === 'ready' && plans.length === 0)
          ? 'Prices could not be loaded. Check your connection and try again.'
          : null;

  return (
    <FormScreen
      raised
      inset
      footer={
        <>
          {ent.isPro || isWebBuild ? null : (
            <Button
              testID="subscribe"
              label="Subscribe"
              accessibilityLabel={plan ? `Subscribe, ${planPriceLine(plan)}` : 'Subscribe'}
              onPress={() => void subscribe()}
              disabled={!plan || restoreGuard.saving}
              loading={buyGuard.saving}
            />
          )}
          <Button testID="close" label="Close" variant="text" onPress={onClose} />
        </>
      }
    >
      <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>
        {isWebBuild ? 'Plans' : ent.isPro ? 'Your paid plan' : 'Paid plan'}
      </Text>
      {reason ? (
        <Text style={[styles.body, { color: c.textSecondary }]}>{PAYWALL_REASON_TEXT[reason]}</Text>
      ) : null}
      {webPreview ? null : (
        <>
          <Text style={[styles.body, { color: c.textSecondary }]}>
            Logging sessions and contacts, and viewing your records, are always free.
          </Text>

          <View style={[styles.table, { borderColor: c.border, backgroundColor: c.surface }]}>
            <View style={styles.tableRow}>
              <Text style={[styles.feature, styles.head, { color: c.textSecondary }]}>Feature</Text>
              <Text style={[styles.cell, styles.head, { color: c.textSecondary }]}>Free</Text>
              <Text style={[styles.cell, styles.head, { color: c.textSecondary }]}>Paid</Text>
            </View>
            {COMPARISON.map((row) => (
              <View
                key={row.feature}
                accessible
                accessibilityLabel={`${row.feature}. Free: ${row.free}. Paid: ${row.paid}.`}
                style={[
                  styles.tableRow,
                  { borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth },
                ]}
              >
                <Text style={[styles.feature, { color: c.text }]}>{row.feature}</Text>
                <Text style={[styles.cell, { color: c.text }]}>{row.free}</Text>
                <Text style={[styles.cell, { color: c.text }]}>{row.paid}</Text>
              </View>
            ))}
          </View>
        </>
      )}

      {isWebBuild ? (
        <Text testID="web-plans-note" style={[styles.body, { color: c.text }]}>
          {webPreview
            ? 'Every feature is available in this web preview. Plans are available in the phone app.'
            : 'Plans are available in the phone app.'}
        </Text>
      ) : ent.isPro ? (
        <View style={styles.gap}>
          <Text testID="pro-status" style={[styles.body, { color: c.text }]}>
            {statusText(ent.info)}
          </Text>
          <Button
            label="Manage subscription"
            variant="secondary"
            onPress={() => openUrl(manageUrl(ent.info))}
          />
        </View>
      ) : (
        <View style={styles.gap}>
          {plans.map((p) => {
            const isSelected = p.id === plan?.id;
            return (
              <Pressable
                key={p.id}
                testID={`plan-${p.kind}`}
                accessibilityRole="radio"
                accessibilityLabel={`${planLabel(p.kind)}, ${planPriceLine(p)}`}
                accessibilityState={{ checked: isSelected }}
                onPress={() => setSelected(p.id)}
                style={[
                  styles.plan,
                  {
                    backgroundColor: isSelected ? c.primaryTint : c.surface,
                    borderColor: isSelected ? c.primary : c.border,
                  },
                ]}
              >
                <Text style={[styles.planName, { color: c.text }]}>
                  {isSelected ? '✓ ' : ''}
                  {planLabel(p.kind)}
                </Text>
                <Text style={[styles.planPrice, { color: c.text }]}>{planPriceLine(p)}</Text>
              </Pressable>
            );
          })}
          {ent.plans.status === 'loading' || ent.plans.status === 'idle' ? (
            <Text style={[styles.body, { color: c.textSecondary }]}>Loading prices...</Text>
          ) : null}
          {unavailableText ? (
            <View style={styles.gap}>
              <Text testID="plans-unavailable" style={[styles.body, { color: c.textSecondary }]}>
                {unavailableText}
              </Text>
              {ent.mode === 'live' ? (
                <Button
                  label="Try again"
                  variant="secondary"
                  compact
                  onPress={() => void loadPlans()}
                />
              ) : null}
            </View>
          ) : null}
          {plan ? (
            <Text style={[styles.body, { color: c.text }]}>
              {planPriceLine(plan)}. Renews automatically until you cancel.
            </Text>
          ) : null}
          <Text style={[styles.foot, { color: c.textSecondary }]}>{renewalText()}</Text>
        </View>
      )}

      {message ? (
        <Text
          testID="paywall-message"
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[styles.body, { color: c.text }]}
        >
          {message}
        </Text>
      ) : null}

      {isWebBuild ? null : (
        <Button
          testID="restore"
          label="Restore purchases"
          variant="secondary"
          onPress={() => void restore()}
          loading={restoreGuard.saving}
          disabled={buyGuard.saving || ent.mode !== 'live'}
        />
      )}

      <View style={styles.links}>
        <Pressable
          testID="terms-link"
          accessibilityRole="link"
          onPress={() => openUrl(TERMS_URL)}
          style={styles.link}
        >
          <Text style={[styles.linkText, { color: c.primary }]}>Terms</Text>
        </Pressable>
        <Pressable
          testID="privacy-link"
          accessibilityRole="link"
          onPress={() => openUrl(PRIVACY_POLICY_URL)}
          style={styles.link}
        >
          <Text style={[styles.linkText, { color: c.primary }]}>Privacy policy</Text>
        </Pressable>
      </View>
      <Text style={[styles.foot, { color: c.textSecondary }]}>
        {isWebBuild
          ? 'Not legal advice.'
          : "Purchases are handled by the store and RevenueCat. Your child's records are never sent with a purchase. Not legal advice."}
      </Text>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title2 },
  body: { ...typography.callout },
  foot: { ...typography.footnote },
  gap: { gap: spacing.md },
  table: { borderWidth: 1, borderRadius: radii.lg, overflow: 'hidden' },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  head: { ...typography.footnote },
  feature: { ...typography.subhead, flex: 1 },
  cell: { ...typography.subhead, minWidth: 76, flexShrink: 0, textAlign: 'right' },
  plan: {
    minHeight: touchTarget.android,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  planName: { ...typography.headline },
  planPrice: {
    ...typography.body,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
    textAlign: 'right',
  },
  links: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xl },
  link: { minHeight: touchTarget.android, justifyContent: 'center' },
  linkText: { ...typography.body },
});
