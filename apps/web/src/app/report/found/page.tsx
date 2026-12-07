'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Lock, ShieldAlert, Upload } from 'lucide-react';
import { NO_FORCED_REWARD_POLICY } from '@campus-find/shared';
import type { CategoryDTO, LocationDTO, PublicItemDTO } from '@campus-find/types';
import { createFoundItemSchema } from '@campus-find/validation';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/context/AuthContext';
import { ApiClientError, apiRequest, API_URL, getAccessToken } from '@/lib/api';

export default function ReportFoundPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [locations, setLocations] = useState<LocationDTO[]>([]);

  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [occurredAt, setOccurredAt] = useState('');
  const [description, setDescription] = useState('');
  const [hiddenIdentifyingDetails, setHiddenIdentifyingDetails] = useState('');
  const [custodySituation, setCustodySituation] = useState<
    'WITH_FINDER' | 'WILL_DEPOSIT_SOON' | 'DEPOSITED_AT_OFFICE'
  >('WILL_DEPOSIT_SOON');
  const [acceptedConductPolicy, setAcceptedConductPolicy] = useState(false);
  const [files, setFiles] = useState<File[]>([]);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdItem, setCreatedItem] = useState<PublicItemDTO | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    async function loadTaxonomy() {
      try {
        const [cats, locs] = await Promise.all([
          apiRequest<CategoryDTO[]>('/taxonomy/categories'),
          apiRequest<LocationDTO[]>('/taxonomy/locations'),
        ]);
        setCategories(cats);
        setLocations(locs);
        if (cats[0]) setCategoryId(cats[0].id);
        if (locs[0]) setLocationId(locs[0].id);
      } catch {
        setServerError('Unable to load categories and campus locations from API.');
      }
    }
    void loadTaxonomy();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setServerError(null);

    const isoDate = occurredAt ? new Date(occurredAt).toISOString() : '';
    const parsed = createFoundItemSchema.safeParse({
      title,
      categoryId,
      locationId,
      occurredAt: isoDate,
      description,
      hiddenIdentifyingDetails: hiddenIdentifyingDetails || null,
      custodySituation,
      acceptedConductPolicy,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed.error.flatten().fieldErrors)) {
        if (v && v[0]) next[k] = v[0];
      }
      setFieldErrors(next);
      return;
    }

    setSubmitting(true);
    try {
      const item = await apiRequest<PublicItemDTO>('/items/found', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });

      if (files.length > 0) {
        const formData = new FormData();
        formData.append('visibility', 'PUBLIC');
        files.slice(0, 5).forEach((f) => formData.append('images', f));

        const token = getAccessToken();
        await fetch(`${API_URL}/items/${item.id}/images`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          body: formData,
          credentials: 'include',
        });
      }

      setCreatedItem(item);
      showToast(`Found report ${item.reportCode} submitted`, 'success');
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Failed to submit found item report.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar />
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        {createdItem ? (
          <div className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-6">
            <div className="flex items-center gap-2 text-[#16A34A]">
              <CheckCircle2 className="h-5 w-5" />
              <h1 className="text-lg font-semibold">Found item report submitted</h1>
            </div>
            <p className="mt-2 text-sm text-[#1F2937]">
              Unique Report ID:{' '}
              <span className="font-mono font-semibold">{createdItem.reportCode}</span>
            </p>
            <p className="mt-1 text-sm text-[#6B7280]">
              Current status: <strong>{createdItem.status.replace(/_/g, ' ')}</strong>. Please deposit the physical item at the College Lost &amp; Found Office so staff can issue an official Custody ID.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href={`/items/${createdItem.id}`}>
                <Button variant="primary">View Report</Button>
              </Link>
              <Link href="/dashboard">
                <Button variant="outline">Back to Dashboard</Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-[#E5E7EB] bg-white p-6">
            <h1 className="text-xl font-semibold text-[#1F2937]">Report a Found Item</h1>
            <p className="mt-1 text-sm text-[#6B7280]">
              Keep sensitive identifying details hidden so only the rightful owner can verify them during claim review.
            </p>

            {serverError ? (
              <div
                role="alert"
                className="mt-4 rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#DC2626]"
              >
                {serverError}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <Input
                label="Item name"
                required
                placeholder="e.g. Silver wristwatch"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                error={fieldErrors.title}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Select
                  label="Category"
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  error={fieldErrors.categoryId}
                  options={categories.map((c) => ({ value: c.id, label: c.name }))}
                />
                <Select
                  label="Location where found"
                  required
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  error={fieldErrors.locationId}
                  options={locations.map((l) => ({ value: l.id, label: l.name }))}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Date and approximate time found"
                  type="datetime-local"
                  required
                  value={occurredAt}
                  onChange={(e) => setOccurredAt(e.target.value)}
                  error={fieldErrors.occurredAt}
                />
                <Select
                  label="Current custody situation"
                  required
                  value={custodySituation}
                  onChange={(e) =>
                    setCustodySituation(
                      e.target.value as
                        | 'WITH_FINDER'
                        | 'WILL_DEPOSIT_SOON'
                        | 'DEPOSITED_AT_OFFICE'
                    )
                  }
                  options={[
                    {
                      value: 'WILL_DEPOSIT_SOON',
                      label: 'Will deposit at Lost & Found Office',
                    },
                    {
                      value: 'DEPOSITED_AT_OFFICE',
                      label: 'Submitted at office (awaiting staff receipt)',
                    },
                    {
                      value: 'WITH_FINDER',
                      label: 'Currently held safely by finder',
                    },
                  ]}
                />
              </div>

              <div className="flex items-start gap-2 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-xs text-[#1E40AF]">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Items are never shown as <strong>In College Custody</strong> until authorized Lost &amp; Found office staff physically inspect and confirm receipt.
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-[#1F2937]">
                  General public description <span className="text-[#DC2626]">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Provide general appearance without revealing secret markings or ID numbers."
                  className="w-full rounded-md border border-[#E5E7EB] p-3 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
                />
                {fieldErrors.description ? (
                  <p className="text-xs font-medium text-[#DC2626]">{fieldErrors.description}</p>
                ) : null}
              </div>

              <div className="rounded-md border border-[#E5E7EB] bg-[#F3F4F6] p-3.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-[#1F2937]">
                  <Lock className="h-4 w-4 text-[#2563EB]" />
                  Hidden identifying details (Encrypted — staff verification only)
                </div>
                <textarea
                  rows={2}
                  value={hiddenIdentifyingDetails}
                  onChange={(e) => setHiddenIdentifyingDetails(e.target.value)}
                  placeholder="Engravings, contents, or markings that only the owner would know."
                  className="w-full rounded-md border border-[#E5E7EB] bg-white p-2.5 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1F2937]">
                  Photograph (up to 5 images — EXIF metadata stripped)
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-4 py-4 text-sm text-[#6B7280] hover:bg-[#F3F4F6]">
                  <Upload className="h-4 w-4" />
                  <span>
                    {files.length > 0
                      ? `${files.length} image(s) selected`
                      : 'Choose JPEG, PNG, or WebP images (max 5 MB each)'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                  />
                </label>
              </div>

              <div className="rounded-md border border-[#E5E7EB] bg-[#F3F4F6] p-3.5 text-xs text-[#1F2937]">
                <p className="font-semibold">College No-Forced-Reward Policy</p>
                <p className="mt-1 leading-relaxed text-[#6B7280]">{NO_FORCED_REWARD_POLICY}</p>
                <label className="mt-3 flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedConductPolicy}
                    onChange={(e) => setAcceptedConductPolicy(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#2563EB]"
                  />
                  <span className="font-medium">
                    I confirm I will not demand money, rewards, or personal favours for returning this item.
                  </span>
                </label>
                {fieldErrors.acceptedConductPolicy ? (
                  <p className="mt-1 text-xs font-medium text-[#DC2626]">
                    {fieldErrors.acceptedConductPolicy}
                  </p>
                ) : null}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Link href="/dashboard">
                  <Button type="button" variant="outline">
                    Cancel
                  </Button>
                </Link>
                <Button type="submit" loading={submitting}>
                  Submit Found Item Report
                </Button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
