'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PlusCircle } from 'lucide-react';
import type { PublicItemDTO } from '@campus-find/types';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import {
  CardGridSkeleton,
  EmptyState,
  ErrorState,
  Pagination,
} from '@/components/ui/DataStates';
import { ItemCard } from '@/components/ui/ItemCard';
import { useAuth } from '@/context/AuthContext';
import { ApiClientError, API_URL, getAccessToken } from '@/lib/api';

export default function MyReportsPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<PublicItemDTO[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMyReports = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const token = getAccessToken();
      const res = await fetch(`${API_URL}/items/my?page=${page}&limit=12`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        credentials: 'include',
      });
      const json = (await res.json()) as {
        success: boolean;
        data: PublicItemDTO[];
        meta?: { totalPages: number };
        error?: { message: string };
      };
      if (!res.ok || !json.success) {
        throw new ApiClientError(res.status, 'LOAD_FAILED', json.error?.message || 'Unable to load reports');
      }
      setItems(json.data);
      setTotalPages(json.meta?.totalPages ?? 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load report history.');
    } finally {
      setLoading(false);
    }
  }, [user, page]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
      return;
    }
    if (user) void loadMyReports();
  }, [authLoading, user, router, loadMyReports]);

  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
          <div>
            <h1 className="text-xl font-semibold text-[#1F2937]">My Report History</h1>
            <p className="mt-1 text-sm text-[#6B7280]">
              Track every lost and found report submitted under your college account.
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/report/lost">
              <Button variant="outline" size="sm">
                <PlusCircle className="h-3.5 w-3.5 text-[#DC2626]" />
                Report Lost
              </Button>
            </Link>
            <Link href="/report/found">
              <Button variant="primary" size="sm">
                <PlusCircle className="h-3.5 w-3.5" />
                Report Found
              </Button>
            </Link>
          </div>
        </div>

        {loading ? (
          <CardGridSkeleton count={6} />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadMyReports()} />
        ) : items.length === 0 ? (
          <EmptyState
            title="No reports yet"
            description="Submit a lost or found report to see it tracked here with status updates and matches."
            action={
              <Link href="/report/lost">
                <Button variant="primary" size="sm">
                  Report Lost Item
                </Button>
              </Link>
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <ItemCard key={item.id} item={item} />
              ))}
            </div>
            <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
