'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import type { ClaimStatus, ItemStatus } from '@campus-find/types';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState } from '@/components/ui/DataStates';
import { ClaimStatusBadge, ItemStatusBadge } from '@/components/ui/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';

interface MyClaimRow {
  id: string;
  claimCode: string;
  itemId: string;
  status: ClaimStatus;
  collectionAuthCode: string | null;
  reviewNotes: string | null;
  createdAt: string;
  item: {
    id: string;
    reportCode: string;
    title: string;
    status: ItemStatus;
    inCollegeCustody: boolean;
    categoryName: string;
    locationName: string;
  };
}

export default function MyClaimsPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [claims, setClaims] = useState<MyClaimRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadClaims = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<MyClaimRow[]>('/claims/my');
      setClaims(data);
    } catch {
      setError('Unable to load your ownership claims.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
      return;
    }
    if (user) void loadClaims();
  }, [authLoading, user, router, loadClaims]);

  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex items-center justify-between border-b border-[#E5E7EB] pb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#2563EB]" />
            <div>
              <h1 className="text-xl font-semibold text-[#1F2937]">My Ownership Claims</h1>
              <p className="text-xs text-[#6B7280]">
                Track verification status, staff review notes, and collection authorization codes.
              </p>
            </div>
          </div>
          <Link href="/">
            <Button variant="outline" size="sm">
              Browse Catalogue
            </Button>
          </Link>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-lg bg-[#F3F4F6]" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadClaims()} />
        ) : claims.length === 0 ? (
          <EmptyState
            title="No claims submitted"
            description="When you find a matching item in the catalogue, open its details page to submit an ownership claim."
            action={
              <Link href="/">
                <Button variant="primary" size="sm">
                  Search Found Items
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-4">
            {claims.map((c) => (
              <div
                key={c.id}
                className="flex flex-col justify-between gap-4 rounded-lg border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#6B7280]">
                      {c.claimCode}
                    </span>
                    <ClaimStatusBadge status={c.status} />
                    <ItemStatusBadge status={c.item.status} />
                  </div>
                  <Link
                    href={`/claims/${c.id}`}
                    className="block text-base font-semibold text-[#1F2937] hover:text-[#2563EB]"
                  >
                    {c.item.title}
                  </Link>
                  <p className="text-xs text-[#6B7280]">
                    {c.item.categoryName} • {c.item.locationName} • Submitted{' '}
                    {new Date(c.createdAt).toLocaleDateString('en-IN')}
                  </p>
                  {c.collectionAuthCode ? (
                    <p className="inline-block rounded border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1 font-mono text-xs font-semibold text-[#16A34A]">
                      Collection Auth Code: {c.collectionAuthCode}
                    </p>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Link href={`/claims/${c.id}`}>
                    <Button variant="outline" size="sm">
                      View Claim &amp; Messages
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
