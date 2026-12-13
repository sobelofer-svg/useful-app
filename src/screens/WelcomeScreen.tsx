import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { FormScreen } from '@/components/ui/Screen';
import { NotLegalAdvice } from '@/components/NotLegalAdvice';
import { TERMS_URL, PRIVACY_POLICY_URL } from '@/config';
import { useRepos } from '@/db/RepoContext';
import { openUrl } from '@/lib/openUrl';
import { platformFeatures } from '@/lib/platformFeatures';
import { requestPersistentStorage } from '@/lib/webStorage';
import { elevation, radii, spacing, touchTarget, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export const CONSENT_LABEL =
  'I understand this app stores sensitive information about my child on this phone. I am a parent or guardian aged 18 or over.';

export const WEB_CONSENT_LABEL =
  'I understand this app stores sensitive information about my child in this browser on this computer. I am a parent or guardian aged 18 or over.';

const isWeb = platformFeatures(Platform.OS).isWeb;

export function WelcomeScreen({ onContinue }: { onContinue: () => void }) {
  const repos = useRepos();
  const { c, scheme } = useTheme();
  const [checked, setChecked] = useState(false);
  const consentLabel = isWeb ? WEB_CONSENT_LABEL : CONSENT_LABEL;

  const cont = () => {
    if (!checked) return;
    repos.setting.set('consentAcceptedAt', new Date().toISOString());
    void requestPersistentStorage();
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
      <View
        style={[
          styles.mark,
          { backgroundColor: c.primary },
          scheme === 'light' ? elevation.button : null,
        ]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Ionicons name="checkmark-done" size={44} color={c.textOnPrimary} />
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: c.text }]}>
        Welcome
      </Text>
      <Text style={[styles.body, { color: c.text }]}>
        Keep a record of the services in your child&apos;s IEP. Log each session, see minutes
        promised next to minutes logged, and export a dated PDF for meetings.
      </Text>
      <View
        style={[
          styles.card,
          {
            backgroundColor: c.surface,
            borderColor: c.border,
            borderWidth: scheme === 'dark' ? 1 : 0,
          },
          scheme === 'light' ? elevation.card : null,
        ]}
      >
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Ionicons name="lock-closed-outline" size={22} color={c.primary} />
        </View>
        <Text style={[styles.cardTitle, { color: c.text }]}>
          {isWeb ? 'Your data stays in this browser' : 'Your data stays on your phone'}
        </Text>
        <Text style={[styles.cardBody, { color: c.textSecondary }]}>
          {isWeb
            ? "Everything you enter is stored in this browser on this computer only. There are no accounts and no servers that hold your information. If you clear this browser's site data, your records are deleted."
            : 'Everything you enter is stored on this device only. There are no accounts and no servers that hold your information.'}
        </Text>
      </View>
      <NotLegalAdvice />
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={consentLabel}
        accessibilityState={{ checked }}
        onPress={() => setChecked((v) => !v)}
        style={styles.consentRow}
        testID="consent-checkbox"
      >
        <View
          style={[
            styles.box,
            {
              borderColor: checked ? c.primary : c.inputBorder,
              backgroundColor: checked ? c.primary : c.surface,
            },
          ]}
        >
          {checked ? <Ionicons name="checkmark" size={18} color={c.textOnPrimary} /> : null}
        </View>
        <Text style={[styles.consentText, { color: c.text }]}>{consentLabel}</Text>
      </Pressable>
      <Text style={[styles.agreeText, { color: c.textSecondary }]}>
        By continuing, you agree to the Terms of Use and the Privacy Policy.
      </Text>
      <View>
        <Pressable
          testID="terms-link"
          accessibilityRole="link"
          accessibilityLabel="Terms of Use"
          accessibilityHint="Opens in your browser"
          onPress={() => openUrl(TERMS_URL)}
          style={styles.link}
        >
          <Text style={[styles.agreeText, styles.linkText, { color: c.primary }]}>
            Terms of Use
          </Text>
        </Pressable>
        <Pressable
          testID="privacy-link"
          accessibilityRole="link"
          accessibilityLabel="Privacy Policy"
          accessibilityHint="Opens in your browser"
          onPress={() => openUrl(PRIVACY_POLICY_URL)}
          style={styles.link}
        >
          <Text style={[styles.agreeText, styles.linkText, { color: c.primary }]}>
            Privacy Policy
          </Text>
        </Pressable>
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.largeTitle },
  body: { ...typography.body },
  mark: {
    width: 88,
    height: 88,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  card: { borderRadius: radii.lg, padding: spacing.lg, gap: spacing.sm },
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
  agreeText: { ...typography.footnote },
  link: { minHeight: touchTarget.min, justifyContent: 'center' },
  linkText: { textDecorationLine: 'underline' },
  hint: { ...typography.footnote, textAlign: 'center' },
});
