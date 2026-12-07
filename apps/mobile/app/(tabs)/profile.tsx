import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { colors, radius, spacing } from '@campus-find/design-system';
import { useMobileAuth } from '@/context/AuthContext';

export default function ProfileScreen() {
  const router = useRouter();
  const { user, logout, registerPushNotifications } = useMobileAuth();

  async function enablePush() {
    try {
      const token = await registerPushNotifications();
      Alert.alert(
        token ? 'Push Enabled' : 'Permission Needed',
        token
          ? 'Device registered for CAMPUS FIND match & claim updates.'
          : 'Enable notification permissions in device settings.'
      );
    } catch (err) {
      Alert.alert(
        'Push Registration',
        err instanceof Error ? err.message : 'Requires physical device with FCM/APNs configured.'
      );
    }
  }

  if (!user) {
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
        <Link href="/register" asChild>
          <Pressable style={styles.outlineBtn}>
            <Text style={styles.outlineBtnText}>Create College Account</Text>
          </Pressable>
        </Link>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.heading}>{user.fullName}</Text>
        <Text style={styles.body}>{user.email}</Text>
        <Text style={styles.meta}>
          {user.department} • {user.role}
        </Text>
      </View>

      <Pressable style={styles.menuItem} onPress={() => router.push('/my-reports')}>
        <Text style={styles.menuText}>My Lost &amp; Found Reports</Text>
      </Pressable>
      <Pressable style={styles.menuItem} onPress={() => router.push('/notifications')}>
        <Text style={styles.menuText}>Notifications</Text>
      </Pressable>
      <Pressable style={styles.menuItem} onPress={() => router.push('/misconduct')}>
        <Text style={styles.menuText}>Help &amp; Report Misconduct</Text>
      </Pressable>
      <Pressable style={styles.menuItem} onPress={() => void enablePush()}>
        <Text style={styles.menuText}>Enable Push Notifications (Android / iOS)</Text>
      </Pressable>

      <Pressable
        style={styles.logoutBtn}
        onPress={() => void logout()}
      >
        <Text style={styles.logoutText}>Sign Out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: colors.bgPage, padding: spacing[4], gap: spacing[3] },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing[4],
    gap: 4,
  },
  heading: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
  body: { fontSize: 14, color: colors.textSecondary },
  meta: { fontSize: 12, fontWeight: '600', color: colors.primary, marginTop: 4 },
  menuItem: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: spacing[4],
    backgroundColor: colors.bgPage,
  },
  menuText: { fontSize: 14, fontWeight: '500', color: colors.textPrimary },
  btn: {
    marginTop: spacing[2],
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingVertical: 13,
    alignItems: 'center',
  },
  btnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  outlineBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingVertical: 13,
    alignItems: 'center',
  },
  outlineBtnText: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  logoutBtn: {
    marginTop: spacing[3],
    borderWidth: 1,
    borderColor: colors.errorBorder,
    backgroundColor: colors.errorSoft,
    borderRadius: radius.sm,
    paddingVertical: 12,
    alignItems: 'center',
  },
  logoutText: { color: colors.error, fontSize: 14, fontWeight: '600' },
});
