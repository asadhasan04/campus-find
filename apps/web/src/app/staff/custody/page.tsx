'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PackageCheck, ShieldCheck } from 'lucide-react';
import type { ClaimStatus, CustodyStatus, ItemStatus } from '@campus-find/types';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import { DataTable, EmptyState, ErrorState } from '@/components/ui/DataStates';
import { Input } from '@/components/ui/Input';
import { Badge, ClaimStatusBadge, ItemStatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/context/AuthContext';
import { ApiClientError, apiRequest } from '@/lib/api';

interface CustodyRow {
  id: string;
  custodyCode: string;
  status: CustodyStatus;
  storageReference: string;
  twoPersonRequired: boolean;
  receivedAt: string;
  item: {
    id: string;
    reportCode: string;
    title: string;
    status: ItemStatus;
    categoryName: string;
  };
}

interface ReviewClaimRow {
  id: string;
  claimCode: string;
  itemId: string;
  status: ClaimStatus;
  collectionAuthCode: string | null;
  claimant: {
    id: string;
    fullName: string;
    email: string;
    department: string;
  };
  item: {
    id: string;
    reportCode: string;
    title: string;
    isHighValue: boolean;
  };
}

export default function StaffCustodyDeskPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [custodies, setCustodies] = useState<CustodyRow[]>([]);
  const [claims, setClaims] = useState<ReviewClaimRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Intake form state
  const [intakeItemId, setIntakeItemId] = useState('');
  const [storageReference, setStorageReference] = useState('');
  const [twoPersonRequired, setTwoPersonRequired] = useState(false);
  const [intaking, setIntaking] = useState(false);

  // Handover form state
  const [handoverClaimId, setHandoverClaimId] = useState('');
  const [collectionAuthCode, setCollectionAuthCode] = useState('');
  const [secondVerifierStaffId, setSecondVerifierStaffId] = useState('');
  const [identityVerified, setIdentityVerified] = useState(false);
  const [handingOver, setHandingOver] = useState(false);

  const loadDesk = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [custRes, claimRes] = await Promise.all([
        apiRequest<CustodyRow[]>('/custody'),
        apiRequest<ReviewClaimRow[]>('/claims'),
      ]);
      setCustodies(custRes);
      setClaims(claimRes);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'You need STAFF or SUPER_ADMIN permissions to access the Custody Desk.'
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
      return;
    }
    if (user) void loadDesk();
  }, [authLoading, user, router, loadDesk]);

  async function handleIntake(e: React.FormEvent) {
    e.preventDefault();
    setIntaking(true);
    try {
      const res = await apiRequest<{ custodyCode: string }>('/custody', {
        method: 'POST',
        body: JSON.stringify({
          itemId: intakeItemId.trim(),
          storageReference: storageReference.trim(),
          twoPersonRequired,
        }),
      });
      showToast(`Custody confirmed (${res.custodyCode})`, 'success');
      setIntakeItemId('');
      setStorageReference('');
      void loadDesk();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : 'Custody intake failed', 'error');
    } finally {
      setIntaking(false);
    }
  }

  async function handleReviewClaim(claimId: string, status: 'APPROVED' | 'REJECTED' | 'DISPUTED') {
    try {
      await apiRequest(`/claims/${claimId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          reviewNotes: `Reviewed at Lost & Found Office Desk (${status})`,
        }),
      });
      showToast(`Claim marked ${status}`, 'success');
      void loadDesk();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : 'Claim update failed', 'error');
    }
  }

  async function handleHandover(e: React.FormEvent) {
    e.preventDefault();
    setHandingOver(true);
    try {
      await apiRequest('/custody/handover', {
        method: 'POST',
        body: JSON.stringify({
          claimId: handoverClaimId.trim(),
          collectionAuthCode: collectionAuthCode.trim(),
          recipientIdentityVerified: identityVerified,
          ...(secondVerifierStaffId.trim()
            ? { secondVerifierStaffId: secondVerifierStaffId.trim() }
            : {}),
        }),
      });
      showToast('Handover completed and item marked RETURNED', 'success');
      setHandoverClaimId('');
      setCollectionAuthCode('');
      setSecondVerifierStaffId('');
      setIdentityVerified(false);
      void loadDesk();
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : 'Handover failed', 'error');
    } finally {
      setHandingOver(false);
    }
  }

  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar />
      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-4">
          <div className="flex items-center gap-2.5">
            <PackageCheck className="h-5 w-5 text-[#2563EB]" />
            <div>
              <h1 className="text-xl font-semibold text-[#1F2937]">
                Official Lost &amp; Found Custody Desk
              </h1>
              <p className="text-xs text-[#6B7280]">
                Confirm physical receipt, manage storage references, verify claims, and record handovers.
              </p>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="h-56 animate-pulse rounded-lg bg-[#F3F4F6]" />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadDesk()} />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Physical Intake Form */}
              <section className="rounded-lg border border-[#E5E7EB] bg-white p-5">
                <h2 className="text-base font-semibold text-[#1F2937]">
                  1. Confirm Physical Custody Intake
                </h2>
                <p className="mt-0.5 text-xs text-[#6B7280]">
                  Enter the Found Item UUID and internal storage bin reference (encrypted at rest).
                </p>
                <form onSubmit={handleIntake} className="mt-4 space-y-3">
                  <Input
                    label="Found Item UUID"
                    required
                    placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                    value={intakeItemId}
                    onChange={(e) => setIntakeItemId(e.target.value)}
                  />
                  <Input
                    label="Storage bin / vault reference"
                    required
                    placeholder="Locker B-14"
                    value={storageReference}
                    onChange={(e) => setStorageReference(e.target.value)}
                  />
                  <label className="flex items-center gap-2 text-xs text-[#1F2937] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={twoPersonRequired}
                      onChange={(e) => setTwoPersonRequired(e.target.checked)}
                      className="h-4 w-4 accent-[#2563EB]"
                    />
                    <span>Require two-person staff verification for handover</span>
                  </label>
                  <Button type="submit" loading={intaking}>
                    Confirm Receipt &amp; Issue Custody ID
                  </Button>
                </form>
              </section>

              {/* Handover Form */}
              <section className="rounded-lg border border-[#E5E7EB] bg-white p-5">
                <h2 className="text-base font-semibold text-[#1F2937]">
                  2. Record Physical Item Handover
                </h2>
                <p className="mt-0.5 text-xs text-[#6B7280]">
                  Verify claimant ID and Collection Authorization Code before marking RETURNED.
                </p>
                <form onSubmit={handleHandover} className="mt-4 space-y-3">
                  <Input
                    label="Approved Claim UUID"
                    required
                    value={handoverClaimId}
                    onChange={(e) => setHandoverClaimId(e.target.value)}
                  />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Input
                      label="Collection Auth Code"
                      required
                      placeholder="AUTH-261207-..."
                      value={collectionAuthCode}
                      onChange={(e) => setCollectionAuthCode(e.target.value)}
                    />
                    <Input
                      label="Second Staff Verifier UUID (high-value)"
                      placeholder="Optional unless high-value"
                      value={secondVerifierStaffId}
                      onChange={(e) => setSecondVerifierStaffId(e.target.value)}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#1F2937] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={identityVerified}
                      onChange={(e) => setIdentityVerified(e.target.checked)}
                      className="h-4 w-4 accent-[#2563EB]"
                    />
                    <span>Physical College ID verified at desk</span>
                  </label>
                  <Button type="submit" variant="primary" loading={handingOver}>
                    Complete Handover &amp; Mark Returned
                  </Button>
                </form>
              </section>
            </div>

            {/* Claims Review Queue */}
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
                <h2 className="text-base font-semibold text-[#1F2937]">
                  Claim Verification Queue
                </h2>
              </div>
              {claims.length === 0 ? (
                <EmptyState title="No claims in queue" description="Submitted claims will appear here." />
              ) : (
                <DataTable
                  headers={['Claim', 'Item', 'Claimant', 'Status', 'Actions']}
                  rows={claims.map((c) => [
                    <Link
                      key="code"
                      href={`/claims/${c.id}`}
                      className="font-mono text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      {c.claimCode}
                    </Link>,
                    <div key="item">
                      <p className="font-medium">{c.item.title}</p>
                      <p className="text-xs text-[#6B7280]">{c.item.reportCode}</p>
                    </div>,
                    <div key="claimant">
                      <p>{c.claimant.fullName}</p>
                      <p className="text-xs text-[#6B7280]">{c.claimant.email}</p>
                    </div>,
                    <ClaimStatusBadge key="status" status={c.status} />,
                    <div key="actions" className="flex flex-wrap gap-1.5">
                      {(c.status === 'PENDING' ||
                        c.status === 'UNDER_REVIEW' ||
                        c.status === 'DISPUTED') && (
                        <>
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => void handleReviewClaim(c.id, 'APPROVED')}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleReviewClaim(c.id, 'DISPUTED')}
                          >
                            Dispute
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => void handleReviewClaim(c.id, 'REJECTED')}
                          >
                            Reject
                          </Button>
                        </>
                      )}
                    </div>,
                  ])}
                />
              )}
            </section>

            {/* Custody Register */}
            <section className="space-y-3">
              <h2 className="text-base font-semibold text-[#1F2937]">Custody Register</h2>
              {custodies.length === 0 ? (
                <EmptyState
                  title="No items in college custody yet"
                  description="Confirm physical intake of found items above to issue official custody IDs."
                />
              ) : (
                <DataTable
                  headers={['Custody ID', 'Item', 'Storage Ref (Staff Only)', 'Dual Handover', 'Status']}
                  rows={custodies.map((r) => [
                    <span key="code" className="font-mono text-xs font-semibold">
                      {r.custodyCode}
                    </span>,
                    <div key="item">
                      <p className="font-medium">{r.item.title}</p>
                      <p className="text-xs text-[#6B7280]">{r.item.reportCode}</p>
                    </div>,
                    <span key="bin" className="font-mono text-xs">
                      {r.storageReference}
                    </span>,
                    <Badge
                      key="dual"
                      label={r.twoPersonRequired ? 'Required' : 'Standard'}
                      tone={r.twoPersonRequired ? 'warning' : 'neutral'}
                    />,
                    <ItemStatusBadge key="st" status={r.item.status} />,
                  ])}
                />
              )}
            </section>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
