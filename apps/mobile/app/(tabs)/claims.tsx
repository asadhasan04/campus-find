import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { claimStatusMeta, colors, radius, spacing } from '@campus-find/design-system';
import type { ClaimStatus } from '@campus-find/types';
import { useMobileAuth } from '@/context/AuthContext';
import { mobileApiRequest } from '@/lib/api';

interface ClaimRow {
  id: string;
  claimCode: string;
  status: ClaimStatus;
  collectionAuthCode: string | null;
  createdAt: string;
  item: {
    title: string;
    categoryName: string;
    locationName: string;
  };
}

export default function ClaimsScreen() {
  const router = useRouter();
  const { user } = useMobileAuth();
  const [claims, setClaims] = useState<ClaimRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadClaims = useCallback(async () => {
    if (!user) return;
    try {
      const data = await mobileApiRequest<ClaimRow[]>('/claims/my');
      setClaims(data);
    } catch {
      setClaims([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      setLoading(true);
      void loadClaims();
    }
  }, [user, loadClaims]);

  if (!user) {
    return (
      <View style={styles.container}>
        <Text style={styles.heading}>My Ownership Claims</Text>
        <Text style={styles.body}>
          Sign in to submit and track ownership claims and collection authorization codes.
        </Text>
        <Link href="/login" asChild>
          <Pressable style={styles.btn}>
            <Text style={styles.btnText}>Sign In</Text>
          </Pressable>
        </Link>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : claims.length === 0 ? (
        <Text style={styles.body}>
          No claims submitted yet. Open a found item in the Catalogue to submit a claim.
        </Text>
      ) : (
        <FlatList
          data={claims}
          keyExtractor={(c) => c.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadClaims();
              }}
            />
          }
          contentContainerStyle={{ gap: spacing[3] }}
          renderItem={({ item }) => (
            <Pressable
              style={styles.card}
              onPress={() => router.push(`/claims/${item.id}`)}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.code}>{item.claimCode}</Text>
                <Text style={styles.status}>
                  {claimStatusMeta[item.status]?.label ?? item.status}
                </Text>
              </View>
              <Text style={styles.title}>{item.item.title}</Text>
              <Text style={styles.meta}>
                {item.item.categoryName} • {item.item.locationName}
              </Text>
              {item.collectionAuthCode ? (
                <Text style={styles.authCode}>
                  Collection Code: {item.collectionAuthCode}
                </Text>
              ) : null}
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPage, padding: spacing[4], gap: spacing[3] },
  heading: { fontSize: 18, fontWeight: '600', color: colors.textPrimary },
  body: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  btn: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing[3],
    gap: 4,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  code: { fontSize: 11, fontWeight: '600', color: colors.textSecondary },
  status: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  title: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  meta: { fontSize: 12, color: colors.textSecondary },
  authCode: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '700',
    color: colors.success,
  },
});
