import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Link, useRouter } from 'expo-router';
import { colors, radius, spacing } from '@campus-find/design-system';
import { NO_FORCED_REWARD_POLICY } from '@campus-find/shared';
import type { CategoryDTO, LocationDTO, PublicItemDTO } from '@campus-find/types';
import { useMobileAuth } from '@/context/AuthContext';
import { mobileApiRequest, mobileUploadImages } from '@/lib/api';

export default function ReportScreen() {
  const router = useRouter();
  const { user } = useMobileAuth();

  const [mode, setMode] = useState<'LOST' | 'FOUND'>('LOST');
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [locations, setLocations] = useState<LocationDTO[]>([]);
  const [categoryId, setCategoryId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [hiddenDetails, setHiddenDetails] = useState('');
  const [custodySituation, setCustodySituation] = useState<
    'WILL_DEPOSIT_SOON' | 'DEPOSITED_AT_OFFICE' | 'WITH_FINDER'
  >('WILL_DEPOSIT_SOON');
  const [acceptedPolicy, setAcceptedPolicy] = useState(false);
  const [photos, setPhotos] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void Promise.all([
      mobileApiRequest<CategoryDTO[]>('/taxonomy/categories').catch(() => []),
      mobileApiRequest<LocationDTO[]>('/taxonomy/locations').catch(() => []),
    ]).then(([cats, locs]) => {
      setCategories(cats);
      setLocations(locs);
      if (cats[0]) setCategoryId(cats[0].id);
      if (locs[0]) setLocationId(locs[0].id);
    });
  }, []);

  async function pickPhotos() {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: 5,
      quality: 0.85,
    });
    if (!res.canceled) {
      setPhotos(res.assets);
    }
  }

  async function handleSubmit() {
    if (!user) {
      router.push('/login');
      return;
    }
    if (!title.trim() || description.trim().length < 10) {
      Alert.alert('Validation', 'Enter an item name and at least a 10-character description.');
      return;
    }
    if (mode === 'FOUND' && !acceptedPolicy) {
      Alert.alert('Policy Required', 'Confirm compliance with the No-Forced-Reward Policy.');
      return;
    }

    setSubmitting(true);
    try {
      const occurredAt = new Date().toISOString();
      const created =
        mode === 'LOST'
          ? await mobileApiRequest<PublicItemDTO>('/items/lost', {
              method: 'POST',
              body: JSON.stringify({
                title: title.trim(),
                categoryId,
                locationId,
                occurredAt,
                description: description.trim(),
                hiddenIdentifyingDetails: hiddenDetails.trim() || null,
                contactPreference: 'IN_APP_ONLY',
              }),
            })
          : await mobileApiRequest<PublicItemDTO>('/items/found', {
              method: 'POST',
              body: JSON.stringify({
                title: title.trim(),
                categoryId,
                locationId,
                occurredAt,
                description: description.trim(),
                hiddenIdentifyingDetails: hiddenDetails.trim() || null,
                custodySituation,
                acceptedConductPolicy: true,
              }),
            });

      if (photos.length > 0) {
        await mobileUploadImages(`/items/${created.id}/images`, photos, {
          visibility: 'PUBLIC',
        });
      }

      Alert.alert('Report Submitted', `Report ID: ${created.reportCode}`);
      setTitle('');
      setDescription('');
      setHiddenDetails('');
      setPhotos([]);
      router.push(`/items/${created.id}`);
    } catch (err) {
      Alert.alert('Submission Failed', err instanceof Error ? err.message : 'Unable to submit.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) {
    return (
      <View style={styles.authGate}>
        <Text style={styles.heading}>Report Lost or Found Item</Text>
        <Text style={styles.body}>
          Sign in with your verified college email to submit lost or found reports.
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
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.segmentRow}>
        {(['LOST', 'FOUND'] as const).map((m) => (
          <Pressable
            key={m}
            onPress={() => setMode(m)}
            style={[styles.segmentBtn, mode === m && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, mode === m && styles.segmentTextActive]}>
              {m === 'LOST' ? 'Report Lost' : 'Report Found'}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Item name *</Text>
      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Black leather wallet"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
      />

      <Text style={styles.label}>Category *</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
        {categories.map((cat) => (
          <Pressable
            key={cat.id}
            onPress={() => setCategoryId(cat.id)}
            style={[styles.chip, categoryId === cat.id && styles.chipActive]}
          >
            <Text style={[styles.chipText, categoryId === cat.id && styles.chipTextActive]}>
              {cat.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <Text style={styles.label}>Campus Location *</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
        {locations.map((loc) => (
          <Pressable
            key={loc.id}
            onPress={() => setLocationId(loc.id)}
            style={[styles.chip, locationId === loc.id && styles.chipActive]}
          >
            <Text style={[styles.chipText, locationId === loc.id && styles.chipTextActive]}>
              {loc.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {mode === 'FOUND' ? (
        <>
          <Text style={styles.label}>Custody Situation</Text>
          <View style={styles.chipWrap}>
            {(
              [
                { key: 'WILL_DEPOSIT_SOON', label: 'Will deposit at office' },
                { key: 'DEPOSITED_AT_OFFICE', label: 'Submitted at office' },
                { key: 'WITH_FINDER', label: 'Held by finder' },
              ] as const
            ).map((opt) => (
              <Pressable
                key={opt.key}
                onPress={() => setCustodySituation(opt.key)}
                style={[styles.chip, custodySituation === opt.key && styles.chipActive]}
              >
                <Text
                  style={[
                    styles.chipText,
                    custodySituation === opt.key && styles.chipTextActive,
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}

      <Text style={styles.label}>Public Description *</Text>
      <TextInput
        multiline
        value={description}
        onChangeText={setDescription}
        placeholder="General appearance (never include serial numbers or private secrets)"
        placeholderTextColor={colors.textMuted}
        style={styles.textArea}
      />

      <Text style={styles.label}>Private Identifying Details (Encrypted)</Text>
      <TextInput
        multiline
        value={hiddenDetails}
        onChangeText={setHiddenDetails}
        placeholder="Hidden engravings, contents, or markings for verification"
        placeholderTextColor={colors.textMuted}
        style={styles.textArea}
      />

      <Pressable style={styles.outlineBtn} onPress={() => void pickPhotos()}>
        <Text style={styles.outlineBtnText}>
          {photos.length > 0
            ? `${photos.length} photo(s) selected (EXIF stripped on upload)`
            : 'Attach Photos (optional, max 5)'}
        </Text>
      </Pressable>

      {mode === 'FOUND' ? (
        <View style={styles.policyBox}>
          <Text style={styles.policyTitle}>No-Forced-Reward Policy</Text>
          <Text style={styles.policyBody}>{NO_FORCED_REWARD_POLICY}</Text>
          <View style={styles.switchRow}>
            <Switch
              value={acceptedPolicy}
              onValueChange={setAcceptedPolicy}
              trackColor={{ true: colors.primary }}
            />
            <Text style={styles.switchLabel}>I will not demand rewards or favours</Text>
          </View>
        </View>
      ) : null}

      <Pressable
        style={[styles.btn, submitting && { opacity: 0.6 }]}
        disabled={submitting}
        onPress={() => void handleSubmit()}
      >
        <Text style={styles.btnText}>
          {submitting
            ? 'Submitting...'
            : mode === 'LOST'
              ? 'Submit Lost Report'
              : 'Submit Found Report'}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  authGate: { flex: 1, backgroundColor: colors.bgPage, padding: spacing[4], gap: spacing[3] },
  container: { padding: spacing[4], gap: spacing[3], backgroundColor: colors.bgPage, paddingBottom: 40 },
  heading: { fontSize: 18, fontWeight: '600', color: colors.textPrimary },
  body: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  segmentRow: { flexDirection: 'row', gap: spacing[2] },
  segmentBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingVertical: 10,
    alignItems: 'center',
  },
  segmentActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  segmentText: { fontSize: 13, fontWeight: '500', color: colors.textSecondary },
  segmentTextActive: { color: colors.primary, fontWeight: '600' },
  label: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing[3],
    color: colors.textPrimary,
  },
  textArea: {
    minHeight: 74,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: spacing[3],
    textAlignVertical: 'top',
    color: colors.textPrimary,
  },
  chipScroll: { flexGrow: 0, maxHeight: 38 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing[3],
    paddingVertical: 7,
    marginRight: spacing[2],
  },
  chipActive: { borderColor: colors.primaryBorder, backgroundColor: colors.primarySoft },
  chipText: { fontSize: 12, color: colors.textSecondary },
  chipTextActive: { color: colors.primary, fontWeight: '600' },
  outlineBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingVertical: 12,
    alignItems: 'center',
  },
  outlineBtnText: { fontSize: 13, fontWeight: '500', color: colors.textPrimary },
  policyBox: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.bgSecondary,
    padding: spacing[3],
    gap: spacing[2],
  },
  policyTitle: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  policyBody: { fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  switchLabel: { fontSize: 13, color: colors.textPrimary, flex: 1 },
  btn: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingVertical: 13,
    alignItems: 'center',
  },
  btnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
});
