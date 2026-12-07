import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { claimStatusMeta, colors, radius, spacing } from '@campus-find/design-system';
import type { ClaimStatus } from '@campus-find/types';
import { mobileApiRequest } from '@/lib/api';

interface ClaimDetailPayload {
  id: string;
  claimCode: string;
  status: ClaimStatus;
  identifyingDescription: string;
  collectionAuthCode: string | null;
  reviewNotes: string | null;
  item: {
    title: string;
    reportCode: string;
    locationName: string;
  };
}

interface ClaimMsg {
  id: string;
  senderName: string;
  senderRole: string;
  body: string;
  createdAt: string;
}

export default function MobileClaimDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [claim, setClaim] = useState<ClaimDetailPayload | null>(null);
  const [messages, setMessages] = useState<ClaimMsg[]>([]);
  const [msgText, setMsgText] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [detail, msgs] = await Promise.all([
        mobileApiRequest<ClaimDetailPayload>(`/claims/${id}`),
        mobileApiRequest<ClaimMsg[]>(`/claims/${id}/messages`).catch(() => []),
      ]);
      setClaim(detail);
      setMessages(msgs);
    } catch {
      setClaim(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function sendMessage() {
    if (!msgText.trim()) return;
    try {
      const created = await mobileApiRequest<ClaimMsg>(`/claims/${id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: msgText.trim() }),
      });
      setMessages((prev) => [...prev, created]);
      setMsgText('');
    } catch (err) {
      Alert.alert('Message Error', err instanceof Error ? err.message : 'Failed to send');
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!claim) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>Claim details unavailable.</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.code}>{claim.claimCode}</Text>
      <Text style={styles.title}>{claim.item.title}</Text>
      <Text style={styles.badge}>{claimStatusMeta[claim.status]?.label ?? claim.status}</Text>

      {claim.collectionAuthCode ? (
        <View style={styles.authBox}>
          <Text style={styles.authTitle}>Ready for Office Collection</Text>
          <Text style={styles.authCode}>Code: {claim.collectionAuthCode}</Text>
        </View>
      ) : null}

      <Text style={styles.sectionLabel}>Submitted Evidence</Text>
      <Text style={styles.body}>{claim.identifyingDescription}</Text>

      <Text style={styles.sectionLabel}>Claim Messages</Text>
      <View style={styles.msgList}>
        {messages.length === 0 ? (
          <Text style={styles.meta}>No messages yet.</Text>
        ) : (
          messages.map((m) => (
            <View key={m.id} style={styles.msgCard}>
              <Text style={styles.msgSender}>
                {m.senderName} ({m.senderRole})
              </Text>
              <Text style={styles.body}>{m.body}</Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.inputRow}>
        <TextInput
          value={msgText}
          onChangeText={setMsgText}
          placeholder="Write a message..."
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />
        <Pressable style={styles.sendBtn} onPress={() => void sendMessage()}>
          <Text style={styles.sendText}>Send</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgPage },
  container: { padding: spacing[4], gap: spacing[3], backgroundColor: colors.bgPage },
  code: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  title: { fontSize: 19, fontWeight: '700', color: colors.textPrimary },
  badge: {
    alignSelf: 'flex-start',
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 4,
  },
  authBox: {
    borderWidth: 1,
    borderColor: colors.successBorder,
    backgroundColor: colors.successSoft,
    borderRadius: radius.sm,
    padding: spacing[3],
  },
  authTitle: { fontSize: 13, fontWeight: '600', color: colors.success },
  authCode: { marginTop: 4, fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  sectionLabel: { marginTop: spacing[2], fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  body: { fontSize: 13, color: colors.textPrimary, lineHeight: 19 },
  meta: { fontSize: 12, color: colors.textSecondary },
  msgList: { gap: spacing[2] },
  msgCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: spacing[3],
    backgroundColor: colors.bgSecondary,
  },
  msgSender: { fontSize: 11, fontWeight: '600', color: colors.textSecondary, marginBottom: 2 },
  inputRow: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[2] },
  input: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing[3],
    color: colors.textPrimary,
  },
  sendBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: spacing[4],
    justifyContent: 'center',
  },
  sendText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  error: { color: colors.error, fontSize: 14 },
});
