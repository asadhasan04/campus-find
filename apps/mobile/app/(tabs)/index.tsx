import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Link } from 'expo-router';
import { colors, radius, spacing } from '@campus-find/design-system';
import type { PublicItemDTO } from '@campus-find/types';
import { mobileApiRequest } from '@/lib/api';

export default function CatalogueScreen() {
  const [items, setItems] = useState<PublicItemDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await mobileApiRequest<PublicItemDTO[]>('/items');
        if (active) setItems(res);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Connect to CAMPUS FIND API to view live items.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.banner}>
        <Text style={styles.brand}>CAMPUS FIND</Text>
        <Text style={styles.tagline}>
          One Campus. One Platform. Every Lost Item Has a Chance to Be Found.
        </Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : error || items.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No campus items loaded</Text>
          <Text style={styles.emptyBody}>
            {error || 'Reported lost and found items will appear here once submitted.'}
          </Text>
          <Link href="/login" asChild>
            <Pressable style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>Sign in with College Email</Text>
            </Pressable>
          </Link>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={styles.itemCard}>
              <Text style={styles.category}>{item.category.name}</Text>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.meta}>
                {item.location.name} • {item.status.replace(/_/g, ' ')}
              </Text>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgPage,
    padding: spacing[4],
  },
  banner: {
    paddingBottom: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: spacing[4],
  },
  brand: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  tagline: {
    marginTop: 4,
    fontSize: 13,
    color: colors.textSecondary,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.bgPage,
    padding: spacing[5],
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  emptyBody: {
    marginTop: 6,
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
  },
  primaryBtn: {
    marginTop: spacing[4],
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingVertical: 11,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  list: {
    gap: spacing[3],
  },
  itemCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing[3],
    backgroundColor: colors.bgPage,
  },
  category: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  title: {
    marginTop: 4,
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  meta: {
    marginTop: 6,
    fontSize: 12,
    color: colors.textSecondary,
  },
});
