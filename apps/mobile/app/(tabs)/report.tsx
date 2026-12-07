import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '@campus-find/design-system';
import { NO_FORCED_REWARD_POLICY } from '@campus-find/shared';

export default function ReportScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Report Lost or Found Item</Text>
      <View style={styles.policyBox}>
        <Text style={styles.policyTitle}>No-Forced-Reward Policy</Text>
        <Text style={styles.policyBody}>{NO_FORCED_REWARD_POLICY}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPage, padding: spacing[4] },
  heading: { fontSize: 18, fontWeight: '600', color: colors.textPrimary, marginBottom: spacing[3] },
  policyBox: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.bgSecondary,
    padding: spacing[4],
  },
  policyTitle: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  policyBody: { marginTop: 6, fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
});
