import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '@campus-find/design-system';
import { mobileApiRequest } from '@/lib/api';

interface Notif {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export default function MobileNotificationsScreen() {
  const [items, setItems] = useState<Notif[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void mobileApiRequest<{ notifications: Notif[] }>('/notifications')
      .then((res) => setItems(res.notifications))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  async function markRead(id: string) {
    try {
      await mobileApiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    } catch {
      // ignore
    }
  }

  return (
    <View style={styles.container}>
      {loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : items.length === 0 ? (
        <Text style={styles.empty}>No notifications yet.</Text>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => n.id}
          contentContainerStyle={{ gap: spacing[3] }}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => void markRead(item.id)}
              style={[styles.card, !item.isRead && styles.unread]}
            >
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.body}>{item.body}</Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPage, padding: spacing[4] },
  empty: { textAlign: 'center', marginTop: 24, color: colors.textSecondary },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing[3],
    gap: 4,
  },
  unread: { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft },
  title: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  body: { fontSize: 13, color: colors.textSecondary },
});
