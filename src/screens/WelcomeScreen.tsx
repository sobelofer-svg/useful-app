import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { FormScreen } from '@/components/ui/Screen';
import { NotLegalAdvice } from '@/components/NotLegalAdvice';
import { useRepos } from '@/db/RepoContext';
import { radii, spacing, touchTarget, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export const CONSENT_LABEL =
  'I understand this app stores sensitive information about my child on this phone. I am a parent or guardian aged 18 or over.';

export function WelcomeScreen({ onContinue }: { onContinue: () => void }) {
  const repos = useRepos();
  const { c } = useTheme();
  const [checked, setChecked] = useState(false);

  const cont = () => {
    if (!checked) return;
    repos.setting.set('consentAcceptedAt', new Date().toISOString());
    onContinue();
  };

  return (
    <FormScreen
      inset
      footer={
        <>
          {!checked ? (
            <Text style={[styles.hint, { color: c.textSecondary }]}>Check the box to continue</Text>
          ) : null}
          <Button label="Continue" onPress={cont} disabled={!checked} testID="continue" />
        </>
      }
    >
      <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>
        Welcome
      </Text>
      <Text style={[styles.body, { color: c.text }]}>
        Keep a record of the services in your child&apos;s IEP. Log each session, see minutes
        promised next to minutes logged, and export a dated PDF for meetings.
      </Text>
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Text style={[styles.cardTitle, { color: c.text }]}>Your data stays on your phone</Text>
        <Text style={[styles.cardBody, { color: c.textSecondary }]}>
          Everything you enter is stored on this device only. There are no accounts and no servers
          that hold your information.
        </Text>
      </View>
      <NotLegalAdvice />
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={CONSENT_LABEL}
        accessibilityState={{ checked }}
        onPress={() => setChecked((v) => !v)}
        style={styles.consentRow}
        testID="consent-checkbox"
      >
        <View
          style={[
            styles.box,
            {
              borderColor: checked ? c.primary : c.border,
              backgroundColor: checked ? c.primary : c.surface,
            },
          ]}
        >
          {checked ? (
            <Text style={{ color: c.textOnPrimary, ...typography.headline }}>{'✓'}</Text>
          ) : null}
        </View>
        <Text style={[styles.consentText, { color: c.text }]}>{CONSENT_LABEL}</Text>
      </Pressable>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.largeTitle },
  body: { ...typography.body },
  card: { borderWidth: 1, borderRadius: radii.lg, padding: spacing.lg, gap: spacing.xs },
  cardTitle: { ...typography.headline },
  cardBody: { ...typography.subhead },
  consentRow: {
    flexDirection: 'row',
    gap: spacing.md,
    minHeight: touchTarget.min,
    alignItems: 'flex-start',
  },
  box: {
    width: 28,
    height: 28,
    borderWidth: 2,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  consentText: { ...typography.body, flex: 1 },
  hint: { ...typography.footnote, textAlign: 'center' },
});
