import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { colors, radius, spacing } from '@campus-find/design-system';
import type { AuthUserDTO } from '@campus-find/types';
import { useMobileAuth } from '@/context/AuthContext';
import { MobileApiError, mobileApiRequest } from '@/lib/api';

export default function MobileLoginScreen() {
  const router = useRouter();
  const { setSignedInUser } = useMobileAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    setError(null);
    setLoading(true);
    try {
      const data = await mobileApiRequest<{
        user: AuthUserDTO;
        accessToken: string;
        refreshToken: string;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          ...(mfaRequired && mfaCode.trim() ? { mfaCode: mfaCode.trim() } : {}),
        }),
      });
      await setSignedInUser(data.user, data.accessToken, data.refreshToken);
      router.replace('/(tabs)');
    } catch (err) {
      if (err instanceof MobileApiError) {
        if (err.code === 'MFA_CODE_REQUIRED') {
          setMfaRequired(true);
          setError('Enter your 6-digit authenticator code.');
        } else if (err.code === 'EMAIL_NOT_VERIFIED') {
          router.push({
            pathname: '/verify-email',
            params: { email: email.trim().toLowerCase() },
          });
        } else {
          setError(err.message);
        }
      } else {
        setError('Sign in failed');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>Sign in to CAMPUS FIND</Text>
      <Text style={styles.subtitle}>
        Use your verified college email address to report items and manage claims.
      </Text>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.label}>College email</Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="student@college.edu"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
      />

      <Text style={styles.label}>Password</Text>
      <TextInput
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        placeholder="Password"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
      />

      {mfaRequired ? (
        <View style={styles.mfaBox}>
          <Text style={styles.mfaLabel}>6-digit authenticator code</Text>
          <TextInput
            value={mfaCode}
            onChangeText={setMfaCode}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="123456"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />
        </View>
      ) : null}

      <Pressable
        style={[styles.btn, loading && styles.btnDisabled]}
        disabled={loading}
        onPress={() => void handleLogin()}
      >
        <Text style={styles.btnText}>{loading ? 'Signing in...' : 'Sign In'}</Text>
      </Pressable>

      <View style={styles.footerRow}>
        <Link href="/register" asChild>
          <Pressable>
            <Text style={styles.link}>Create college account</Text>
          </Pressable>
        </Link>
        <Link href="/verify-email" asChild>
          <Pressable>
            <Text style={styles.linkMuted}>Verify email</Text>
          </Pressable>
        </Link>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: colors.bgPage, padding: spacing[4], gap: spacing[3] },
  heading: { fontSize: 20, fontWeight: '700', color: colors.textPrimary },
  subtitle: { fontSize: 13, color: colors.textSecondary, marginBottom: spacing[2] },
  label: { fontSize: 13, fontWeight: '500', color: colors.textPrimary },
  error: {
    color: colors.error,
    backgroundColor: colors.errorSoft,
    borderColor: colors.errorBorder,
    borderWidth: 1,
    borderRadius: radius.sm,
    padding: spacing[3],
    fontSize: 13,
  },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing[3],
    color: colors.textPrimary,
    backgroundColor: colors.bgPage,
  },
  mfaBox: {
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    padding: spacing[3],
    gap: spacing[2],
  },
  mfaLabel: { fontSize: 12, fontWeight: '600', color: colors.primary },
  btn: {
    marginTop: spacing[2],
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingVertical: 13,
    alignItems: 'center',
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  footerRow: {
    marginTop: spacing[3],
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  link: { fontSize: 13, fontWeight: '600', color: colors.primary },
  linkMuted: { fontSize: 13, color: colors.textSecondary },
});
