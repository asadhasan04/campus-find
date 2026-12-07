import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '@campus-find/design-system';

export default function ClaimsScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.heading}>My Ownership Claims</Text>
      <Text style={styles.body}>
        Track submitted claims, collection authorization codes, and staff verification updates here.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPage, padding: spacing[4] },
  heading: { fontSize: 18, fontWeight: '600', color: colors.textPrimary, marginBottom: spacing[2] },
  body: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
});
