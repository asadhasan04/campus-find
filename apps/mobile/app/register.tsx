import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { colors, radius, spacing } from '@campus-find/design-system';
import { NO_FORCED_REWARD_POLICY } from '@campus-find/shared';
import { registerSchema } from '@campus-find/validation';
import { mobileApiRequest } from '@/lib/api';

export default function MobileRegisterScreen() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('');
  const [course, setCourse] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState('1st Year');
  const [designation, setDesignation] = useState<'STUDENT' | 'FACULTY'>('STUDENT');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedConductPolicy, setAcceptedConductPolicy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleRegister() {
    setError(null);
    const parsed = registerSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
      department,
      course: course || null,
      yearOfStudy: designation === 'STUDENT' ? yearOfStudy : null,
      designation,
      acceptedConductPolicy,
    });

    if (!parsed.success) {
      const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      setError(firstErr || 'Check registration fields and try again.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await mobileApiRequest<{ devOtpPreview?: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      if (res.devOtpPreview) {
        Alert.alert('Verification Code (Dev)', `Code: ${res.devOtpPreview}`);
      }
      router.replace({
        pathname: '/verify-email',
        params: { email: parsed.data.email },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>College Registration</Text>
      <Text style={styles.subtitle}>
        Register using your approved college email domain.
      </Text>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.segmentRow}>
        {(['STUDENT', 'FACULTY'] as const).map((d) => (
          <Pressable
            key={d}
            onPress={() => setDesignation(d)}
            style={[styles.segmentBtn, designation === d && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, designation === d && styles.segmentTextActive]}>
              {d === 'STUDENT' ? 'Student' : 'Faculty'}
            </Text>
          </Pressable>
        ))}
      </View>

      <TextInput
        placeholder="Full Name"
        placeholderTextColor={colors.textMuted}
        value={fullName}
        onChangeText={setFullName}
        style={styles.input}
      />
      <TextInput
        placeholder="College Email (e.g. name@college.edu)"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        style={styles.input}
      />
      <TextInput
        placeholder="Department"
        placeholderTextColor={colors.textMuted}
        value={department}
        onChangeText={setDepartment}
        style={styles.input}
      />
      <TextInput
        placeholder="Course / Program (optional)"
        placeholderTextColor={colors.textMuted}
        value={course}
        onChangeText={setCourse}
        style={styles.input}
      />
      {designation === 'STUDENT' ? (
        <TextInput
          placeholder="Year of Study (e.g. 2nd Year)"
          placeholderTextColor={colors.textMuted}
          value={yearOfStudy}
          onChangeText={setYearOfStudy}
          style={styles.input}
        />
      ) : null}
      <TextInput
        placeholder="Password (min 10 chars, mixed case, number, symbol)"
        placeholderTextColor={colors.textMuted}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        style={styles.input}
      />
      <TextInput
        placeholder="Confirm Password"
        placeholderTextColor={colors.textMuted}
        secureTextEntry
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        style={styles.input}
      />

      <View style={styles.policyBox}>
        <Text style={styles.policyTitle}>No-Forced-Reward Policy</Text>
        <Text style={styles.policyText}>{NO_FORCED_REWARD_POLICY}</Text>
        <View style={styles.switchRow}>
          <Switch
            value={acceptedConductPolicy}
            onValueChange={setAcceptedConductPolicy}
            trackColor={{ true: colors.primary }}
          />
          <Text style={styles.switchLabel}>I agree to the College Conduct Policy</Text>
        </View>
      </View>

      <Pressable
        style={[styles.btn, submitting && styles.btnDisabled]}
        disabled={submitting}
        onPress={() => void handleRegister()}
      >
        <Text style={styles.btnText}>
          {submitting ? 'Creating account...' : 'Register & Verify Email'}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing[4], gap: spacing[3], backgroundColor: colors.bgPage },
  heading: { fontSize: 20, fontWeight: '700', color: colors.textPrimary },
  subtitle: { fontSize: 13, color: colors.textSecondary },
  error: {
    color: colors.error,
    backgroundColor: colors.errorSoft,
    borderColor: colors.errorBorder,
    borderWidth: 1,
    borderRadius: radius.sm,
    padding: spacing[3],
    fontSize: 13,
  },
  segmentRow: { flexDirection: 'row', gap: spacing[2] },
  segmentBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingVertical: 10,
    alignItems: 'center',
  },
  segmentActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  segmentText: { fontSize: 13, fontWeight: '500', color: colors.textSecondary },
  segmentTextActive: { color: colors.primary, fontWeight: '600' },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing[3],
    color: colors.textPrimary,
  },
  policyBox: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.bgSecondary,
    padding: spacing[3],
    gap: spacing[2],
  },
  policyTitle: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  policyText: { fontSize: 12, color: colors.textSecondary, lineHeight: 17 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  switchLabel: { fontSize: 13, fontWeight: '500', color: colors.textPrimary },
  btn: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingVertical: 13,
    alignItems: 'center',
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
});
