import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { colors, radius, spacing } from '@campus-find/design-system';
import type { CategoryDTO, LocationDTO, PublicItemDTO } from '@campus-find/types';
import { mobileApiRequest } from '@/lib/api';

export default function SearchScreen() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [locations, setLocations] = useState<LocationDTO[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | undefined>();
  const [selectedLocationId, setSelectedLocationId] = useState<string | undefined>();
  const [inCustodyOnly, setInCustodyOnly] = useState(false);
  const [results, setResults] = useState<PublicItemDTO[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void Promise.all([
      mobileApiRequest<CategoryDTO[]>('/taxonomy/categories').catch(() => []),
      mobileApiRequest<LocationDTO[]>('/taxonomy/locations').catch(() => []),
    ]).then(([cats, locs]) => {
      setCategories(cats);
      setLocations(locs);
    });
  }, []);

  const runSearch = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '24' });
      if (query.trim()) params.set('q', query.trim());
      if (selectedCategoryId) params.set('categoryId', selectedCategoryId);
      if (selectedLocationId) params.set('locationId', selectedLocationId);
      if (inCustodyOnly) params.set('inCustodyOnly', 'true');

      const items = await mobileApiRequest<PublicItemDTO[]>(`/items?${params.toString()}`);
      setResults(items);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, [query, selectedCategoryId, selectedLocationId, inCustodyOnly]);

  useEffect(() => {
    void runSearch();
  }, [runSearch]);

  return (
    <View style={styles.container}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
        onSubmitEditing={() => void runSearch()}
        placeholder="Search item name, keyword, or code..."
        placeholderTextColor={colors.textMuted}
        style={styles.input}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
        <Pressable
          onPress={() => setSelectedCategoryId(undefined)}
          style={[styles.chip, !selectedCategoryId && styles.chipActive]}
        >
          <Text style={[styles.chipText, !selectedCategoryId && styles.chipTextActive]}>
            All Categories
          </Text>
        </Pressable>
        {categories.map((cat) => (
          <Pressable
            key={cat.id}
            onPress={() =>
              setSelectedCategoryId((prev) => (prev === cat.id ? undefined : cat.id))
            }
            style={[styles.chip, selectedCategoryId === cat.id && styles.chipActive]}
          >
            <Text
              style={[
                styles.chipText,
                selectedCategoryId === cat.id && styles.chipTextActive,
              ]}
            >
              {cat.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
        <Pressable
          onPress={() => setSelectedLocationId(undefined)}
          style={[styles.chip, !selectedLocationId && styles.chipActive]}
        >
          <Text style={[styles.chipText, !selectedLocationId && styles.chipTextActive]}>
            All Locations
          </Text>
        </Pressable>
        {locations.map((loc) => (
          <Pressable
            key={loc.id}
            onPress={() =>
              setSelectedLocationId((prev) => (prev === loc.id ? undefined : loc.id))
            }
            style={[styles.chip, selectedLocationId === loc.id && styles.chipActive]}
          >
            <Text
              style={[
                styles.chipText,
                selectedLocationId === loc.id && styles.chipTextActive,
              ]}
            >
              {loc.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.toggleRow}>
        <Text style={styles.toggleLabel}>In College Custody only</Text>
        <Switch
          value={inCustodyOnly}
          onValueChange={setInCustodyOnly}
          trackColor={{ true: colors.primary }}
        />
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />
      ) : results.length === 0 ? (
        <Text style={styles.emptyText}>No items match your filters.</Text>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ gap: spacing[3], paddingBottom: spacing[6] }}
          renderItem={({ item }) => (
            <Pressable
              style={styles.card}
              onPress={() => router.push(`/items/${item.id}`)}
            >
              <Text style={styles.cardMeta}>
                {item.type} • {item.category.name} • {item.location.name}
              </Text>
              <Text style={styles.cardTitle}>{item.title}</Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPage, padding: spacing[4], gap: spacing[2] },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing[3],
    color: colors.textPrimary,
    backgroundColor: colors.bgPage,
  },
  chipScroll: { flexGrow: 0, maxHeight: 38 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing[3],
    paddingVertical: 7,
    marginRight: spacing[2],
    backgroundColor: colors.bgPage,
  },
  chipActive: { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft },
  chipText: { fontSize: 12, color: colors.textSecondary },
  chipTextActive: { color: colors.primary, fontWeight: '600' },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing[1],
  },
  toggleLabel: { fontSize: 13, fontWeight: '500', color: colors.textPrimary },
  emptyText: { marginTop: spacing[6], textAlign: 'center', color: colors.textSecondary },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing[3],
  },
  cardMeta: { fontSize: 11, color: colors.textSecondary },
  cardTitle: { marginTop: 4, fontSize: 15, fontWeight: '600', color: colors.textPrimary },
});
