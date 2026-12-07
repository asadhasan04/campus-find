import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { colors, itemStatusMeta, radius, spacing } from '@campus-find/design-system';
import type { PublicItemDTO } from '@campus-find/types';
import { mobileApiRequest } from '@/lib/api';

export default function MobileMyReportsScreen() {
  const router = useRouter();
  const [items, setItems] = useState<PublicItemDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void mobileApiRequest<PublicItemDTO[]>('/items/my')
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <View style={styles.container}>
      {loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : items.length === 0 ? (
        <Text style={styles.empty}>You have not submitted any reports yet.</Text>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ gap: spacing[3] }}
          renderItem={({ item }) => (
            <Pressable
              style={styles.card}
              onPress={() => router.push(`/items/${item.id}`)}
            >
              <Text style={styles.code}>
                {item.reportCode} • {item.type}
              </Text>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.status}>
                {itemStatusMeta[item.status]?.label ?? item.status}
              </Text>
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
  code: { fontSize: 11, color: colors.textSecondary },
  title: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  status: { fontSize: 12, fontWeight: '600', color: colors.primary },
});
