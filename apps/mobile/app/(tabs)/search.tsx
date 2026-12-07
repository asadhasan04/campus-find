import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, spacing } from '@campus-find/design-system';

export default function SearchScreen() {
  const [query, setQuery] = useState('');

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Search Campus Items</Text>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search by item name, category, or location"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
      />
      <Text style={styles.helper}>
        Filter by Lost/Found, Category, Campus Location, and College Office Custody in Phase 2 &amp; 5.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPage, padding: spacing[4] },
  heading: { fontSize: 18, fontWeight: '600', color: colors.textPrimary, marginBottom: spacing[3] },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing[3],
    color: colors.textPrimary,
    backgroundColor: colors.bgPage,
  },
  helper: { marginTop: spacing[3], fontSize: 13, color: colors.textSecondary },
});
