import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { colors, itemStatusMeta, radius, spacing } from '@campus-find/design-system';
import type { PublicItemDTO } from '@campus-find/types';
import { useMobileAuth } from '@/context/AuthContext';
import { mobileApiRequest } from '@/lib/api';

type TypeFilter = 'ALL' | 'LOST' | 'FOUND' | 'CUSTODY';

export default function CatalogueScreen() {
  const router = useRouter();
  const { user } = useMobileAuth();
  const [items, setItems] = useState<PublicItemDTO[]>([]);
  const [filter, setFilter] = useState<TypeFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadItems = useCallback(async () => {
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '20' });
      if (filter === 'LOST') params.set('type', 'LOST');
      if (filter === 'FOUND') params.set('type', 'FOUND');
      if (filter === 'CUSTODY') params.set('inCustodyOnly', 'true');

      const res = await mobileApiRequest<PublicItemDTO[]>(`/items?${params.toString()}`);
      setItems(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to reach CAMPUS FIND API.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter]);

  useEffect(() => {
    setLoading(true);
    void loadItems();
  }, [loadItems]);

  return (
    <View style={styles.container}>
      <View style={styles.banner}>
        <Text style={styles.brand}>CAMPUS FIND</Text>
        <Text style={styles.tagline}>
          One Campus. One Platform. Every Lost Item Has a Chance to Be Found.
        </Text>

        <View style={styles.chipRow}>
          {(
            [
              { key: 'ALL', label: 'All' },
              { key: 'LOST', label: 'Lost' },
              { key: 'FOUND', label: 'Found' },
              { key: 'CUSTODY', label: 'In Custody' },
            ] as const
          ).map((c) => (
            <Pressable
              key={c.key}
              onPress={() => setFilter(c.key)}
              style={[styles.chip, filter === c.key && styles.chipActive]}
            >
              <Text style={[styles.chipText, filter === c.key && styles.chipTextActive]}>
                {c.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : error ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Connection unavailable</Text>
          <Text style={styles.emptyBody}>{error}</Text>
          <Pressable style={styles.primaryBtn} onPress={() => void loadItems()}>
            <Text style={styles.primaryBtnText}>Retry</Text>
          </Pressable>
        </View>
      ) : items.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No campus items found</Text>
          <Text style={styles.emptyBody}>
            Reported lost and found belongings matching this filter will appear here.
          </Text>
          {!user ? (
            <Link href="/login" asChild>
              <Pressable style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>Sign in with College Email</Text>
              </Pressable>
            </Link>
          ) : null}
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadItems();
              }}
            />
          }
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const thumb = item.images[0]?.thumbnailUrl || item.images[0]?.url;
            const statusLabel = itemStatusMeta[item.status]?.label ?? item.status;
            return (
              <Pressable
                style={styles.itemCard}
                onPress={() => router.push(`/items/${item.id}`)}
              >
                <View style={styles.thumbBox}>
                  {thumb ? (
                    <Image source={{ uri: thumb }} style={styles.thumbImg} resizeMode="cover" />
                  ) : (
                    <Text style={styles.noPhotoText}>No photo</Text>
                  )}
                </View>
                <View style={styles.cardBody}>
                  <Text style={styles.category}>
                    {item.type} • {item.category.name}
                  </Text>
                  <Text style={styles.title} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {item.location.name}
                  </Text>
                  <View style={styles.statusRow}>
                    <Text style={styles.statusPill}>{statusLabel}</Text>
                    <Text style={styles.detailsLink}>View Details</Text>
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPage, padding: spacing[4] },
  banner: {
    paddingBottom: spacing[3],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: spacing[3],
  },
  brand: { fontSize: 20, fontWeight: '700', color: colors.textPrimary },
  tagline: { marginTop: 2, fontSize: 12, color: colors.textSecondary },
  chipRow: { flexDirection: 'row', gap: spacing[2], marginTop: spacing[3] },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing[3],
    paddingVertical: 6,
    backgroundColor: colors.bgPage,
  },
  chipActive: { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft },
  chipText: { fontSize: 12, fontWeight: '500', color: colors.textSecondary },
  chipTextActive: { color: colors.primary, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing[5],
  },
  emptyTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  emptyBody: { marginTop: 6, fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
  primaryBtn: {
    marginTop: spacing[4],
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingVertical: 11,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  list: { gap: spacing[3], paddingBottom: spacing[6] },
  itemCard: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing[3],
    gap: spacing[3],
    backgroundColor: colors.bgPage,
  },
  thumbBox: {
    width: 84,
    height: 84,
    borderRadius: radius.sm,
    backgroundColor: colors.bgSecondary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImg: { width: '100%', height: '100%' },
  noPhotoText: { fontSize: 11, color: colors.textMuted },
  cardBody: { flex: 1, justifyContent: 'space-between' },
  category: { fontSize: 11, fontWeight: '600', color: colors.textSecondary },
  title: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  meta: { fontSize: 12, color: colors.textSecondary },
  statusRow: {
    marginTop: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusPill: {
    fontSize: 11,
    fontWeight: '500',
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  detailsLink: { fontSize: 12, fontWeight: '600', color: colors.primary },
});
