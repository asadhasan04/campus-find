import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { colors, radius, spacing } from '@campus-find/design-system';
import { NO_FORCED_REWARD_POLICY } from '@campus-find/shared';
import type { MisconductCategory } from '@campus-find/types';
import { mobileApiRequest } from '@/lib/api';

const CATEGORIES: Array<{ key: MisconductCategory; label: string }> = [
  { key: 'REWARD_DEMAND', label: 'Reward Demand' },
  { key: 'HARASSMENT', label: 'Harassment' },
  { key: 'THREATS', label: 'Threats' },
  { key: 'REFUSAL_TO_RETURN', label: 'Refusal to Return' },
  { key: 'FAKE_REPORT', label: 'Fake Report' },
  { key: 'OTHER', label: 'Other' },
];

export default function MobileMisconductScreen() {
  const router = useRouter();
  const [category, setCategory] = useState<MisconductCategory>('REWARD_DEMAND');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    if (description.trim().length < 15) {
      Alert.alert('Details Required', 'Describe the incident (min 15 characters).');
      return;
    }
    setSubmitting(true);
    try {
      const res = await mobileApiRequest<{ reportCode: string }>('/misconduct', {
        method: 'POST',
        body: JSON.stringify({ category, description: description.trim() }),
      });
      Alert.alert('Complaint Submitted', `Case ID: ${res.reportCode}`);
      router.back();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to submit.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.policy}>{NO_FORCED_REWARD_POLICY}</Text>
      <View style={styles.chipWrap}>
        {CATEGORIES.map((c) => (
          <Pressable
            key={c.key}
            onPress={() => setCategory(c.key)}
            style={[styles.chip, category === c.key && styles.chipActive]}
          >
            <Text style={[styles.chipText, category === c.key && styles.chipTextActive]}>
              {c.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        multiline
        value={description}
        onChangeText={setDescription}
        placeholder="Describe what happened..."
        placeholderTextColor={colors.textMuted}
        style={styles.textArea}
      />
      <Pressable
        style={[styles.btn, submitting && { opacity: 0.6 }]}
        disabled={submitting}
        onPress={() => void submit()}
      >
        <Text style={styles.btnText}>
          {submitting ? 'Submitting...' : 'Submit Misconduct Report'}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing[4], gap: spacing[3], backgroundColor: colors.bgPage },
  policy: {
    fontSize: 12,
    color: colors.textSecondary,
    backgroundColor: colors.bgSecondary,
    padding: spacing[3],
    borderRadius: radius.sm,
    lineHeight: 18,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing[3],
    paddingVertical: 7,
  },
  chipActive: { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft },
  chipText: { fontSize: 12, color: colors.textSecondary },
  chipTextActive: { color: colors.primary, fontWeight: '600' },
  textArea: {
    minHeight: 100,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: spacing[3],
    textAlignVertical: 'top',
    color: colors.textPrimary,
  },
  btn: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingVertical: 13,
    alignItems: 'center',
  },
  btnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
});
