'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState } from '@/components/ui/DataStates';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export default function NotificationsPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        unreadCount: number;
        notifications: NotificationItem[];
      }>('/notifications?limit=30');
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      setError('Unable to load notifications right now.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
      return;
    }
    if (user) void loadNotifications();
  }, [authLoading, user, router, loadNotifications]);

  async function markRead(id: string) {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      showToast('Unable to mark notification as read', 'error');
    }
  }

  async function markAllRead() {
    try {
      await apiRequest('/notifications/read-all', { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      showToast('All notifications marked as read', 'success');
    } catch {
      showToast('Unable to update notifications', 'error');
    }
  }

  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex items-center justify-between border-b border-[#E5E7EB] pb-4">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-[#2563EB]" />
            <div>
              <h1 className="text-xl font-semibold text-[#1F2937]">Notifications</h1>
              <p className="text-xs text-[#6B7280]">{unreadCount} unread</p>
            </div>
          </div>
          {unreadCount > 0 ? (
            <Button variant="outline" size="sm" onClick={() => void markAllRead()}>
              <CheckCheck className="h-4 w-4" />
              Mark all read
            </Button>
          ) : null}
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-lg bg-[#F3F4F6]" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadNotifications()} />
        ) : notifications.length === 0 ? (
          <EmptyState
            title="No notifications"
            description="Possible item matches, custody updates, and claim alerts will appear here."
          />
        ) : (
          <ul className="space-y-3">
            {notifications.map((n) => (
              <li
                key={n.id}
                className={`flex items-start justify-between gap-4 rounded-lg border p-4 ${
                  n.isRead
                    ? 'border-[#E5E7EB] bg-white'
                    : 'border-[#BFDBFE] bg-[#EFF6FF]'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-[#1F2937]">{n.title}</p>
                  <p className="mt-1 text-sm text-[#6B7280]">{n.body}</p>
                  <p className="mt-2 text-xs text-[#9CA3AF]">
                    {new Date(n.createdAt).toLocaleString('en-IN')}
                  </p>
                </div>
                {!n.isRead ? (
                  <Button variant="outline" size="sm" onClick={() => void markRead(n.id)}>
                    Mark read
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </main>
      <Footer />
    </div>
  );
}
