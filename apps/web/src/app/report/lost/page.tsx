'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Lock, Upload } from 'lucide-react';
import type { CategoryDTO, LocationDTO, PublicItemDTO } from '@campus-find/types';
import { createLostItemSchema } from '@campus-find/validation';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/context/AuthContext';
import { ApiClientError, apiRequest, API_URL, getAccessToken } from '@/lib/api';

export default function ReportLostPage() {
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
  const [contactPreference, setContactPreference] = useState<
    'IN_APP_ONLY' | 'OFFICE_HANDOVER' | 'COLLEGE_EMAIL'
  >('IN_APP_ONLY');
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
    const parsed = createLostItemSchema.safeParse({
      title,
      categoryId,
      locationId,
      occurredAt: isoDate,
      description,
      hiddenIdentifyingDetails: hiddenIdentifyingDetails || null,
      contactPreference,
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
      const item = await apiRequest<PublicItemDTO>('/items/lost', {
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
      showToast(`Lost report ${item.reportCode} submitted`, 'success');
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Failed to submit lost item report.'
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
              <h1 className="text-lg font-semibold">Lost item report submitted</h1>
            </div>
            <p className="mt-2 text-sm text-[#1F2937]">
              Unique Report ID:{' '}
              <span className="font-mono font-semibold">{createdItem.reportCode}</span>
            </p>
            <p className="mt-1 text-sm text-[#6B7280]">
              Our matching engine is checking existing found reports and will notify you of possible matches.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href={`/items/${createdItem.id}`}>
                <Button variant="primary">View Report &amp; Matches</Button>
              </Link>
              <Link href="/dashboard">
                <Button variant="outline">Back to Dashboard</Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-[#E5E7EB] bg-white p-6">
            <h1 className="text-xl font-semibold text-[#1F2937]">Report a Lost Item</h1>
            <p className="mt-1 text-sm text-[#6B7280]">
              Provide accurate public details so finders or office staff can identify a potential match without exposing sensitive ownership proof.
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
                placeholder="e.g. Black leather wallet"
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
                  label="Location where lost"
                  required
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  error={fieldErrors.locationId}
                  options={locations.map((l) => ({ value: l.id, label: l.name }))}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Approximate date and time lost"
                  type="datetime-local"
                  required
                  value={occurredAt}
                  onChange={(e) => setOccurredAt(e.target.value)}
                  error={fieldErrors.occurredAt}
                />
                <Select
                  label="Contact preference"
                  required
                  value={contactPreference}
                  onChange={(e) =>
                    setContactPreference(
                      e.target.value as 'IN_APP_ONLY' | 'OFFICE_HANDOVER' | 'COLLEGE_EMAIL'
                    )
                  }
                  options={[
                    { value: 'IN_APP_ONLY', label: 'In-app claim messaging only (Recommended)' },
                    { value: 'OFFICE_HANDOVER', label: 'College Lost & Found Office handover' },
                    { value: 'COLLEGE_EMAIL', label: 'College email notification' },
                  ]}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-[#1F2937]">
                  Public description <span className="text-[#DC2626]">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe colour, brand, or general appearance. Do NOT include serial numbers or private secrets here."
                  className="w-full rounded-md border border-[#E5E7EB] p-3 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
                />
                {fieldErrors.description ? (
                  <p className="text-xs font-medium text-[#DC2626]">{fieldErrors.description}</p>
                ) : null}
              </div>

              <div className="rounded-md border border-[#E5E7EB] bg-[#F3F4F6] p-3.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-[#1F2937]">
                  <Lock className="h-4 w-4 text-[#2563EB]" />
                  Private identifying details (Encrypted — never shown publicly)
                </div>
                <textarea
                  rows={2}
                  value={hiddenIdentifyingDetails}
                  onChange={(e) => setHiddenIdentifyingDetails(e.target.value)}
                  placeholder="Unique marks, engraving, sticker inside, or partial serial reference used later for ownership verification."
                  className="w-full rounded-md border border-[#E5E7EB] bg-white p-2.5 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1F2937]">
                  Photograph (optional, up to 5 images — EXIF metadata automatically stripped)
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

              <div className="flex justify-end gap-2 pt-2">
                <Link href="/dashboard">
                  <Button type="button" variant="outline">
                    Cancel
                  </Button>
                </Link>
                <Button type="submit" loading={submitting}>
                  Submit Lost Item Report
                </Button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
