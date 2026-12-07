import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { colors, radius, spacing } from '@campus-find/design-system';

export default function ProfileScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.heading}>College Account</Text>
      <Text style={styles.body}>
        Sign in with your verified college email to manage reports, claims, and notifications.
      </Text>
      <Link href="/login" asChild>
        <Pressable style={styles.btn}>
          <Text style={styles.btnText}>Sign In</Text>
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPage, padding: spacing[4] },
  heading: { fontSize: 18, fontWeight: '600', color: colors.textPrimary, marginBottom: spacing[2] },
  body: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  btn: {
    marginTop: spacing[4],
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
});
