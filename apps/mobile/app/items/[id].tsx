import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { colors, itemStatusMeta, radius, spacing } from '@campus-find/design-system';
import type { PublicItemDTO } from '@campus-find/types';
import { useMobileAuth } from '@/context/AuthContext';
import { mobileApiRequest, mobileUploadImages } from '@/lib/api';

export default function MobileItemDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useMobileAuth();

  const [item, setItem] = useState<PublicItemDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [claimOpen, setClaimOpen] = useState(false);
  const [identifyingDescription, setIdentifyingDescription] = useState('');
  const [ownershipDetails, setOwnershipDetails] = useState('');
  const [evidenceAssets, setEvidenceAssets] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const loadItem = useCallback(async () => {
    setLoading(true);
    try {
      const data = await mobileApiRequest<PublicItemDTO>(`/items/${id}`);
      setItem(data);
    } catch {
      setItem(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadItem();
  }, [loadItem]);

  async function pickEvidence() {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: 4,
      quality: 0.85,
    });
    if (!res.canceled) {
      setEvidenceAssets(res.assets);
    }
  }

  async function submitClaim() {
    if (!item || identifyingDescription.trim().length < 15) {
      Alert.alert('Details Required', 'Describe unique identifying marks (min 15 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const created = await mobileApiRequest<{ id: string; claimCode: string }>('/claims', {
        method: 'POST',
        body: JSON.stringify({
          itemId: item.id,
          identifyingDescription: identifyingDescription.trim(),
          ownershipDetails: ownershipDetails.trim() || null,
        }),
      });

      if (evidenceAssets.length > 0) {
        await mobileUploadImages(`/claims/${created.id}/evidence`, evidenceAssets);
      }

      Alert.alert('Claim Submitted', `Reference: ${created.claimCode}`);
      setClaimOpen(false);
      router.push(`/claims/${created.id}`);
    } catch (err) {
      Alert.alert('Claim Error', err instanceof Error ? err.message : 'Unable to submit claim.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!item) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Item report not found.</Text>
      </View>
    );
  }

  const photo = item.images[0]?.url;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.imageBox}>
        {photo ? (
          <Image source={{ uri: photo }} style={styles.image} resizeMode="contain" />
        ) : (
          <Text style={styles.noPhoto}>No public photograph</Text>
        )}
      </View>

      <View style={styles.badgeRow}>
        <Text style={styles.badge}>{item.type}</Text>
        <Text style={styles.badge}>{itemStatusMeta[item.status]?.label ?? item.status}</Text>
        <Text style={styles.code}>{item.reportCode}</Text>
      </View>

      <Text style={styles.title}>{item.title}</Text>
      <Text style={styles.meta}>
        {item.category.name} • {item.location.name}
      </Text>
      <Text style={styles.meta}>
        Reported {new Date(item.reportedAt).toLocaleDateString('en-IN')}
      </Text>

      {item.inCollegeCustody ? (
        <View style={styles.custodyBanner}>
          <Text style={styles.custodyText}>
            Physically Verified in Official College Custody
          </Text>
        </View>
      ) : null}

      <Text style={styles.sectionLabel}>Description</Text>
      <Text style={styles.description}>{item.description}</Text>

      {user &&
      item.type === 'FOUND' &&
      item.reporterSummary.id !== user.id &&
      item.status !== 'RETURNED' ? (
        <View style={styles.claimSection}>
          {!claimOpen ? (
            <Pressable style={styles.primaryBtn} onPress={() => setClaimOpen(true)}>
              <Text style={styles.primaryBtnText}>Submit Ownership Claim</Text>
            </Pressable>
          ) : (
            <View style={styles.claimForm}>
              <Text style={styles.sectionLabel}>Ownership Verification (Encrypted)</Text>
              <TextInput
                multiline
                value={identifyingDescription}
                onChangeText={setIdentifyingDescription}
                placeholder="Hidden marks, engravings, or unique contents..."
                placeholderTextColor={colors.textMuted}
                style={styles.textArea}
              />
              <TextInput
                multiline
                value={ownershipDetails}
                onChangeText={setOwnershipDetails}
                placeholder="Purchase or ownership details (optional)"
                placeholderTextColor={colors.textMuted}
                style={styles.textArea}
              />
              <Pressable style={styles.outlineBtn} onPress={() => void pickEvidence()}>
                <Text style={styles.outlineBtnText}>
                  {evidenceAssets.length > 0
                    ? `${evidenceAssets.length} evidence photo(s) attached`
                    : 'Attach Private Evidence Photos'}
                </Text>
              </Pressable>
              <Pressable
                style={[styles.primaryBtn, submitting && { opacity: 0.6 }]}
                disabled={submitting}
                onPress={() => void submitClaim()}
              >
                <Text style={styles.primaryBtnText}>
                  {submitting ? 'Submitting...' : 'Confirm & Submit Claim'}
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgPage },
  container: { padding: spacing[4], gap: spacing[3], backgroundColor: colors.bgPage },
  imageBox: {
    height: 220,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSecondary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
  noPhoto: { color: colors.textMuted, fontSize: 13 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' },
  badge: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  code: { fontSize: 11, color: colors.textSecondary },
  title: { fontSize: 20, fontWeight: '700', color: colors.textPrimary },
  meta: { fontSize: 13, color: colors.textSecondary },
  custodyBanner: {
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    padding: spacing[3],
  },
  custodyText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  sectionLabel: { marginTop: spacing[2], fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  description: { fontSize: 14, color: colors.textPrimary, lineHeight: 21 },
  claimSection: { marginTop: spacing[3] },
  claimForm: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing[4],
    gap: spacing[3],
  },
  textArea: {
    minHeight: 76,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: spacing[3],
    textAlignVertical: 'top',
    color: colors.textPrimary,
  },
  primaryBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  outlineBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingVertical: 11,
    alignItems: 'center',
  },
  outlineBtnText: { color: colors.textPrimary, fontSize: 13, fontWeight: '500' },
  errorText: { color: colors.error, fontSize: 14 },
});
