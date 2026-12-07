'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell,
  FileText,
  PlusCircle,
  Search,
  Sparkles,
} from 'lucide-react';
import type { ClaimStatus, MatchResultDTO, PublicItemDTO } from '@campus-find/types';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import {
  CardGridSkeleton,
  EmptyState,
  StatCard,
} from '@/components/ui/DataStates';
import { ItemCard } from '@/components/ui/ItemCard';
import {
  ClaimStatusBadge,
  ItemStatusBadge,
  ItemTypeBadge,
} from '@/components/ui/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';

interface MyClaimSummary {
  id: string;
  claimCode: string;
  status: ClaimStatus;
  item: {
    id: string;
    reportCode: string;
    title: string;
  };
}

interface NotificationSummary {
  unreadCount: number;
  notifications: Array<{
    id: string;
    type: string;
    title: string;
    body: string;
    isRead: boolean;
    createdAt: string;
  }>;
}

export default function StudentDashboardPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [searchTerm, setSearchTerm] = useState('');
  const [recentFound, setRecentFound] = useState<PublicItemDTO[]>([]);
  const [recentLost, setRecentLost] = useState<PublicItemDTO[]>([]);
  const [myReports, setMyReports] = useState<PublicItemDTO[]>([]);
  const [myClaims, setMyClaims] = useState<MyClaimSummary[]>([]);
  const [possibleMatches, setPossibleMatches] = useState<MatchResultDTO[]>([]);
  const [notifications, setNotifications] = useState<NotificationSummary>({
    unreadCount: 0,
    notifications: [],
  });
  const [loadingData, setLoadingData] = useState(true);

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      const [foundRes, lostRes, myRes, claimsRes, notifRes] = await Promise.all([
        apiRequest<PublicItemDTO[]>('/items?type=FOUND&limit=6').catch(() => []),
        apiRequest<PublicItemDTO[]>('/items?type=LOST&limit=6').catch(() => []),
        apiRequest<PublicItemDTO[]>('/items/my?limit=5').catch(() => []),
        apiRequest<MyClaimSummary[]>('/claims/my').catch(() => []),
        apiRequest<NotificationSummary>('/notifications?limit=5').catch(() => ({
          unreadCount: 0,
          notifications: [],
        })),
      ]);

      setRecentFound(foundRes);
      setRecentLost(lostRes);
      setMyReports(myRes);
      setMyClaims(claimsRes);
      setNotifications(notifRes);

      if (myRes.length > 0) {
        const matchLists = await Promise.all(
          myRes.slice(0, 3).map((item) =>
            apiRequest<MatchResultDTO[]>(`/items/${item.id}/matches`).catch(() => [])
          )
        );
        setPossibleMatches(matchLists.flat().slice(0, 6));
      } else {
        setPossibleMatches([]);
      }
    } finally {
      setLoadingData(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
      return;
    }
    if (user) {
      void loadDashboard();
    }
  }, [authLoading, user, router, loadDashboard]);

  if (authLoading || !user) {
    return (
      <div className="min-h-screen bg-white">
        <Navbar />
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <CardGridSkeleton count={6} />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar />

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6">
        {/* Welcome & Quick Actions */}
        <section className="flex flex-col gap-4 rounded-lg border border-[#E5E7EB] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-[#1F2937]">
              Welcome, {user.fullName}
            </h1>
            <p className="mt-1 text-sm text-[#6B7280]">
              {user.department}
              {user.course ? ` • ${user.course}` : ''}
              {user.yearOfStudy ? ` • ${user.yearOfStudy}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/report/lost">
              <Button variant="outline">
                <PlusCircle className="h-4 w-4 text-[#DC2626]" />
                Report Lost Item
              </Button>
            </Link>
            <Link href="/report/found">
              <Button variant="primary">
                <PlusCircle className="h-4 w-4" />
                Report Found Item
              </Button>
            </Link>
          </div>
        </section>

        {/* Dashboard Search Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            router.push(
              searchTerm.trim()
                ? `/?q=${encodeURIComponent(searchTerm.trim())}`
                : '/'
            );
          }}
          className="flex h-11 items-center overflow-hidden rounded-md border border-[#E5E7EB] bg-white focus-within:border-[#2563EB]"
        >
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search lost or found items across campus..."
            aria-label="Search campus items"
            className="h-full flex-1 px-4 text-sm text-[#1F2937] placeholder:text-[#9CA3AF] focus:outline-none"
          />
          <button
            type="submit"
            className="flex h-full items-center gap-2 border-l border-[#E5E7EB] bg-[#F3F4F6] px-4 text-sm font-medium text-[#1F2937] hover:bg-[#E5E7EB] cursor-pointer"
          >
            <Search className="h-4 w-4" />
            Search
          </button>
        </form>

        {/* Live Account Counts (Derived from API only) */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="My Reports" value={myReports.length} hint="Active & historical submissions" />
          <StatCard label="Possible Matches" value={possibleMatches.length} hint="Based on your open reports" />
          <StatCard label="Unread Notifications" value={notifications.unreadCount} hint="Match & account updates" />
          <StatCard label="My Claims" value={myClaims.length} hint="Submitted ownership claims" />
        </section>

        {/* Possible Matches */}
        <section aria-labelledby="possible-matches-heading">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#2563EB]" />
              <h2 id="possible-matches-heading" className="text-base font-semibold text-[#1F2937]">
                Possible Matches
              </h2>
            </div>
          </div>
          {possibleMatches.length === 0 ? (
            <EmptyState
              title="No possible matches yet"
              description="When you report a lost or found item, our matching engine checks campus reports and notifies you here."
            />
          ) : (
            <div className="space-y-3">
              <p className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2 text-xs text-[#92400E]">
                {possibleMatches[0].disclaimer}
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {possibleMatches.map((match) => (
                  <div key={match.id} className="space-y-1">
                    <div className="text-xs font-medium text-[#2563EB]">
                      Match confidence: {Math.round(match.score * 100)}%
                    </div>
                    <ItemCard item={match.candidateItem} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* My Reports & Notifications Two-Column Summary */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-lg border border-[#E5E7EB] bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#6B7280]" />
                <h2 className="text-base font-semibold text-[#1F2937]">My Reports</h2>
              </div>
              <Link href="/my-reports" className="text-xs font-semibold text-[#2563EB] hover:underline">
                View all
              </Link>
            </div>
            {myReports.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#6B7280]">
                You have not submitted any lost or found reports yet.
              </p>
            ) : (
              <ul className="divide-y divide-[#E5E7EB]">
                {myReports.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <Link
                        href={`/items/${item.id}`}
                        className="block truncate text-sm font-medium text-[#1F2937] hover:text-[#2563EB]"
                      >
                        {item.title}
                      </Link>
                      <span className="text-xs text-[#6B7280]">
                        {item.reportCode} • {item.location.name}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <ItemTypeBadge type={item.type} />
                      <ItemStatusBadge status={item.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-lg border border-[#E5E7EB] bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#6B7280]" />
                <h2 className="text-base font-semibold text-[#1F2937]">Notifications</h2>
              </div>
              <Link href="/notifications" className="text-xs font-semibold text-[#2563EB] hover:underline">
                View all
              </Link>
            </div>
            {notifications.notifications.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#6B7280]">
                No notifications yet.
              </p>
            ) : (
              <ul className="divide-y divide-[#E5E7EB]">
                {notifications.notifications.map((n) => (
                  <li key={n.id} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-[#1F2937]">{n.title}</p>
                      {!n.isRead ? (
                        <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-[#6B7280]">{n.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* My Claims Preview */}
        <section className="rounded-lg border border-[#E5E7EB] bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#1F2937]">My Claims</h2>
            <Link href="/claims" className="text-xs font-semibold text-[#2563EB] hover:underline">
              Manage claims
            </Link>
          </div>
          {myClaims.length === 0 ? (
            <p className="py-4 text-center text-sm text-[#6B7280]">
              No ownership claims submitted yet.
            </p>
          ) : (
            <ul className="divide-y divide-[#E5E7EB]">
              {myClaims.slice(0, 4).map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <Link
                      href={`/claims/${c.id}`}
                      className="text-sm font-medium text-[#1F2937] hover:text-[#2563EB]"
                    >
                      {c.item.title}
                    </Link>
                    <p className="text-xs text-[#6B7280]">{c.claimCode}</p>
                  </div>
                  <ClaimStatusBadge status={c.status} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recently Found Items */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#1F2937]">Recently Found Items</h2>
            <Link href="/?type=FOUND" className="text-xs font-semibold text-[#2563EB] hover:underline">
              Browse all found
            </Link>
          </div>
          {loadingData ? (
            <CardGridSkeleton count={3} />
          ) : recentFound.length === 0 ? (
            <EmptyState
              title="No found items reported yet"
              description="Found belongings reported by students or verified by campus staff will appear here."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recentFound.map((item) => (
                <ItemCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </section>

        {/* Recently Reported Lost Items */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#1F2937]">Recently Reported Lost Items</h2>
            <Link href="/?type=LOST" className="text-xs font-semibold text-[#2563EB] hover:underline">
              Browse all lost
            </Link>
          </div>
          {loadingData ? (
            <CardGridSkeleton count={3} />
          ) : recentLost.length === 0 ? (
            <EmptyState
              title="No lost items reported yet"
              description="Lost belongings reported by students and faculty will appear here."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recentLost.map((item) => (
                <ItemCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}
