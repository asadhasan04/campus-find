'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Calendar,
  Flag,
  Lock,
  MapPin,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  Tag,
  Upload,
} from 'lucide-react';
import type { ItemStatus, MatchResultDTO, PublicItemDTO } from '@campus-find/types';
import { createClaimSchema } from '@campus-find/validation';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import { CardGridSkeleton, ErrorState } from '@/components/ui/DataStates';
import { ItemCard } from '@/components/ui/ItemCard';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { ItemStatusBadge, ItemTypeBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/context/AuthContext';
import { ApiClientError, apiRequest, API_URL, getAccessToken } from '@/lib/api';

interface ItemDetailPayload extends PublicItemDTO {
  statusHistory: Array<{
    id: string;
    fromStatus: ItemStatus | null;
    toStatus: ItemStatus;
    reason: string | null;
    createdAt: string;
  }>;
}

export default function ItemDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [item, setItem] = useState<ItemDetailPayload | null>(null);
  const [matches, setMatches] = useState<MatchResultDTO[]>([]);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [identifyingDescription, setIdentifyingDescription] = useState('');
  const [ownershipDetails, setOwnershipDetails] = useState('');
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [submittingClaim, setSubmittingClaim] = useState(false);

  const loadItem = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const detail = await apiRequest<ItemDetailPayload>(`/items/${params.id}`);
      setItem(detail);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load item details.');
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    void loadItem();
  }, [loadItem]);

  useEffect(() => {
    if (!user || !item) return;
    const canSeeMatches =
      item.reporterSummary.id === user.id ||
      user.role === 'STAFF' ||
      user.role === 'MODERATOR' ||
      user.role === 'SUPER_ADMIN';

    if (!canSeeMatches) return;

    void apiRequest<MatchResultDTO[]>(`/items/${item.id}/matches`)
      .then(setMatches)
      .catch(() => setMatches([]));
  }, [user, item]);

  async function handleArchive() {
    if (!item) return;
    setArchiving(true);
    try {
      await apiRequest(`/items/${item.id}`, { method: 'DELETE' });
      showToast('Report archived', 'success');
      setArchiveOpen(false);
      router.push('/my-reports');
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : 'Cannot archive report', 'error');
    } finally {
      setArchiving(false);
    }
  }

  async function handleClaimSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    setClaimError(null);

    const parsed = createClaimSchema.safeParse({
      itemId: item.id,
      identifyingDescription,
      ownershipDetails: ownershipDetails || null,
    });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setClaimError(
        flat.identifyingDescription?.[0] ||
          flat.ownershipDetails?.[0] ||
          'Check your claim details and try again.'
      );
      return;
    }

    setSubmittingClaim(true);
    try {
      const created = await apiRequest<{ id: string; claimCode: string; isDisputed: boolean }>(
        '/claims',
        {
          method: 'POST',
          body: JSON.stringify(parsed.data),
        }
      );

      if (evidenceFiles.length > 0) {
        const formData = new FormData();
        evidenceFiles.slice(0, 4).forEach((f) => formData.append('images', f));
        const token = getAccessToken();
        await fetch(`${API_URL}/claims/${created.id}/evidence`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          body: formData,
          credentials: 'include',
        });
      }

      showToast(
        created.isDisputed
          ? `Claim ${created.claimCode} submitted and flagged for manual dispute review`
          : `Claim ${created.claimCode} submitted`,
        'success'
      );
      setClaimModalOpen(false);
      router.push(`/claims/${created.id}`);
    } catch (err) {
      setClaimError(err instanceof ApiClientError ? err.message : 'Failed to submit claim.');
    } finally {
      setSubmittingClaim(false);
    }
  }

  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <Link
          href="/"
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-[#6B7280] hover:text-[#1F2937]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to catalogue
        </Link>

        {loading ? (
          <CardGridSkeleton count={2} />
        ) : error || !item ? (
          <ErrorState message={error || 'Item not found'} onRetry={() => void loadItem()} />
        ) : (
          <div className="space-y-10">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              {/* Left Photos */}
              <div className="lg:col-span-6">
                <div className="aspect-[4/3] w-full overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#F3F4F6]">
                  {item.images[activePhotoIdx]?.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.images[activePhotoIdx].url!}
                      alt={item.title}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center text-[#9CA3AF]">
                      <Tag className="h-10 w-10 stroke-[1.5]" />
                      <span className="mt-2 text-sm">No public photograph uploaded</span>
                    </div>
                  )}
                </div>

                {item.images.length > 1 ? (
                  <div className="mt-3 flex gap-2 overflow-x-auto">
                    {item.images.map((img, idx) => (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => setActivePhotoIdx(idx)}
                        className={`h-16 w-16 shrink-0 overflow-hidden rounded-md border bg-[#F3F4F6] cursor-pointer ${
                          idx === activePhotoIdx ? 'border-[#2563EB]' : 'border-[#E5E7EB]'
                        }`}
                      >
                        {img.url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={img.url} alt="" className="h-full w-full object-cover" />
                        ) : null}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Right Details */}
              <div className="space-y-5 lg:col-span-6">
                <div className="flex flex-wrap items-center gap-2">
                  <ItemTypeBadge type={item.type} />
                  <ItemStatusBadge status={item.status} />
                  <span className="rounded border border-[#E5E7EB] bg-[#F3F4F6] px-2 py-0.5 font-mono text-xs text-[#6B7280]">
                    {item.reportCode}
                  </span>
                </div>

                <div>
                  <p className="text-xs font-medium text-[#6B7280]">{item.category.name}</p>
                  <h1 className="mt-1 text-2xl font-semibold text-[#1F2937]">{item.title}</h1>
                </div>

                {item.inCollegeCustody ? (
                  <div className="flex items-start gap-2.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 text-sm text-[#1E40AF]">
                    <PackageCheck className="mt-0.5 h-5 w-5 shrink-0" />
                    <div>
                      <p className="font-semibold">Physically Verified in College Custody</p>
                      <p className="text-xs">
                        This item has been inspected and received at the official Lost &amp; Found office.
                      </p>
                    </div>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-4 text-sm sm:grid-cols-2">
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#6B7280]" />
                    <div>
                      <p className="text-xs text-[#6B7280]">Campus Location</p>
                      <p className="font-medium text-[#1F2937]">{item.location.name}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#6B7280]" />
                    <div>
                      <p className="text-xs text-[#6B7280]">
                        {item.type === 'LOST' ? 'Approximate Date Lost' : 'Date Found'}
                      </p>
                      <p className="font-medium text-[#1F2937]">
                        {new Date(item.occurredAt).toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <h2 className="text-sm font-semibold text-[#1F2937]">Description</h2>
                  <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[#4B5563]">
                    {item.description}
                  </p>
                </div>

                <div className="rounded-md border border-[#E5E7EB] p-3.5 text-xs text-[#6B7280]">
                  Reported by <strong className="text-[#1F2937]">{item.reporterSummary.displayName}</strong>{' '}
                  ({item.reporterSummary.department}). Personal contact numbers and hidden identifying evidence are never exposed publicly.
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {item.type === 'FOUND' &&
                  user &&
                  user.id !== item.reporterSummary.id &&
                  item.status !== 'RETURNED' &&
                  item.status !== 'ARCHIVED' ? (
                    <Button variant="primary" onClick={() => setClaimModalOpen(true)}>
                      <ShieldCheck className="h-4 w-4" />
                      Submit Ownership Claim
                    </Button>
                  ) : null}

                  {!user && item.type === 'FOUND' && item.status !== 'RETURNED' ? (
                    <Link href="/login">
                      <Button variant="primary">Sign in to Claim Ownership</Button>
                    </Link>
                  ) : null}

                  {user ? (
                    <Link href={`/misconduct?itemId=${item.id}`}>
                      <Button variant="outline" size="sm">
                        <Flag className="h-3.5 w-3.5 text-[#D97706]" />
                        Report Suspicious Activity
                      </Button>
                    </Link>
                  ) : null}

                  {user &&
                  (user.id === item.reporterSummary.id || user.role === 'SUPER_ADMIN') &&
                  item.status !== 'ARCHIVED' &&
                  item.status !== 'RETURNED' ? (
                    <Button variant="outline" size="sm" onClick={() => setArchiveOpen(true)}>
                      Archive Report
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Possible Matches Section (for report owner / staff) */}
            {matches.length > 0 ? (
              <section className="border-t border-[#E5E7EB] pt-8">
                <div className="mb-3 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#2563EB]" />
                  <h2 className="text-base font-semibold text-[#1F2937]">Possible Matches</h2>
                </div>
                <p className="mb-4 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2 text-xs text-[#92400E]">
                  {matches[0].disclaimer}
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {matches.map((m) => (
                    <div key={m.id} className="space-y-1">
                      <span className="text-xs font-medium text-[#2563EB]">
                        Match score: {Math.round(m.score * 100)}%
                      </span>
                      <ItemCard item={m.candidateItem} />
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {/* Immutable Status Timeline */}
            <section className="border-t border-[#E5E7EB] pt-8">
              <h2 className="mb-4 text-base font-semibold text-[#1F2937]">Status Timeline</h2>
              <ol className="space-y-3">
                {item.statusHistory.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E5E7EB] bg-white px-4 py-3 text-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      <ItemStatusBadge status={entry.toStatus} />
                      <span className="text-[#1F2937]">
                        {entry.reason || 'Status updated'}
                      </span>
                    </div>
                    <span className="text-xs text-[#6B7280]">
                      {new Date(entry.createdAt).toLocaleString('en-IN')}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </main>

      <Modal
        open={claimModalOpen}
        onClose={() => setClaimModalOpen(false)}
        title="Submit Ownership Claim"
      >
        <form onSubmit={handleClaimSubmit} className="space-y-4">
          <div className="flex items-start gap-2 rounded-md border border-[#E5E7EB] bg-[#F3F4F6] p-3 text-xs text-[#6B7280]">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
            <span>
              Your answers and supporting evidence are encrypted at rest and never exposed publicly. Never share passwords, OTPs, or recovery codes.
            </span>
          </div>

          {claimError ? (
            <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-xs text-[#DC2626]">
              {claimError}
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[#1F2937]">
              Unique identifying characteristics <span className="text-[#DC2626]">*</span>
            </label>
            <textarea
              rows={3}
              required
              value={identifyingDescription}
              onChange={(e) => setIdentifyingDescription(e.target.value)}
              placeholder="Describe hidden marks, engraving, contents inside, lock-screen description, or serial suffix."
              className="w-full rounded-md border border-[#E5E7EB] p-2.5 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[#1F2937]">
              Purchase or ownership details (optional)
            </label>
            <textarea
              rows={2}
              value={ownershipDetails}
              onChange={(e) => setOwnershipDetails(e.target.value)}
              placeholder="Approximate purchase date, store, warranty info, or distinctive accessories."
              className="w-full rounded-md border border-[#E5E7EB] p-2.5 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#1F2937]">
              Supporting evidence photos (optional, stored privately via signed URLs)
            </label>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-3 py-3 text-xs text-[#6B7280] hover:bg-[#F3F4F6]">
              <Upload className="h-4 w-4" />
              <span>
                {evidenceFiles.length > 0
                  ? `${evidenceFiles.length} evidence file(s) selected`
                  : 'Attach receipt or original item photo (max 4)'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={(e) => setEvidenceFiles(Array.from(e.target.files ?? []))}
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setClaimModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submittingClaim}>
              Submit Claim
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={() => void handleArchive()}
        title="Archive item report?"
        description="Archived reports are removed from active campus search results. You can keep the record in your report history."
        confirmLabel="Archive"
        loading={archiving}
      />

      <Footer />
    </div>
  );
}
