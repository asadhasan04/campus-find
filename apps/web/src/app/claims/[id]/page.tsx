'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Flag, Lock, Send, ShieldCheck } from 'lucide-react';
import type { ClaimStatus, ItemStatus } from '@campus-find/types';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/DataStates';
import { ClaimStatusBadge, ItemStatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/context/AuthContext';
import { ApiClientError, apiRequest } from '@/lib/api';

interface ClaimDetail {
  id: string;
  claimCode: string;
  itemId: string;
  status: ClaimStatus;
  identifyingDescription: string;
  ownershipDetails: string | null;
  evidenceSignedUrls: string[];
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
  statusHistory: Array<{
    id: string;
    toStatus: ClaimStatus;
    reason: string | null;
    createdAt: string;
  }>;
}

interface ClaimMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  body: string;
  isFlagged: boolean;
  createdAt: string;
}

export default function ClaimDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [claim, setClaim] = useState<ClaimDetail | null>(null);
  const [messages, setMessages] = useState<ClaimMessage[]>([]);
  const [msgBody, setMsgBody] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [detail, msgs] = await Promise.all([
        apiRequest<ClaimDetail>(`/claims/${params.id}`),
        apiRequest<ClaimMessage[]>(`/claims/${params.id}/messages`).catch(() => []),
      ]);
      setClaim(detail);
      setMessages(msgs);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load claim details.');
    } finally {
      setLoading(false);
    }
  }, [user, params.id]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
      return;
    }
    if (user) void loadData();
  }, [authLoading, user, router, loadData]);

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!msgBody.trim()) return;
    setSendingMsg(true);
    try {
      const created = await apiRequest<ClaimMessage>(`/claims/${params.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: msgBody.trim() }),
      });
      setMessages((prev) => [...prev, created]);
      setMsgBody('');
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : 'Unable to send message', 'error');
    } finally {
      setSendingMsg(false);
    }
  }

  async function handleReportMessage(messageId: string) {
    try {
      const res = await apiRequest<{ misconductReportCode: string }>(
        `/messages/${messageId}/report`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, isFlagged: true } : m))
      );
      showToast(`Message flagged for moderators (${res.misconductReportCode})`, 'info');
    } catch {
      showToast('Failed to report message', 'error');
    }
  }

  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <Link
          href="/claims"
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-[#6B7280] hover:text-[#1F2937]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Claims
        </Link>

        {loading ? (
          <div className="h-64 animate-pulse rounded-lg bg-[#F3F4F6]" />
        ) : error || !claim ? (
          <ErrorState message={error || 'Claim not found'} onRetry={() => void loadData()} />
        ) : (
          <div className="space-y-6">
            {/* Header & Auth Code */}
            <section className="rounded-lg border border-[#E5E7EB] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#6B7280]">
                      {claim.claimCode}
                    </span>
                    <ClaimStatusBadge status={claim.status} />
                    <ItemStatusBadge status={claim.item.status} />
                  </div>
                  <h1 className="mt-2 text-xl font-semibold text-[#1F2937]">
                    {claim.item.title}
                  </h1>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    {claim.item.reportCode} • {claim.item.categoryName} • {claim.item.locationName}
                  </p>
                </div>

                <Link href={`/items/${claim.item.id}`}>
                  <Button variant="outline" size="sm">
                    View Item Report
                  </Button>
                </Link>
              </div>

              {claim.collectionAuthCode ? (
                <div className="mt-4 flex items-start gap-2.5 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] p-4">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
                  <div>
                    <p className="text-sm font-semibold text-[#16A34A]">
                      Ownership Verified — Ready for Office Collection
                    </p>
                    <p className="mt-1 text-sm text-[#1F2937]">
                      Present your College ID and Collection Authorization Code at the Lost &amp; Found Office:{' '}
                      <span className="font-mono font-bold">{claim.collectionAuthCode}</span>
                    </p>
                  </div>
                </div>
              ) : null}

              {claim.reviewNotes ? (
                <div className="mt-4 rounded-md border border-[#E5E7EB] bg-[#F3F4F6] p-3 text-xs text-[#1F2937]">
                  <span className="font-semibold">Staff review notes:</span> {claim.reviewNotes}
                </div>
              ) : null}
            </section>

            {/* Encrypted Evidence Summary */}
            <section className="rounded-lg border border-[#E5E7EB] bg-white p-5">
              <div className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-[#1F2937]">
                <Lock className="h-4 w-4 text-[#2563EB]" />
                Submitted Ownership Verification Evidence (Private)
              </div>
              <p className="text-sm text-[#4B5563]">{claim.identifyingDescription}</p>
              {claim.ownershipDetails ? (
                <p className="mt-2 text-sm text-[#6B7280]">
                  <strong>Additional details:</strong> {claim.ownershipDetails}
                </p>
              ) : null}

              {claim.evidenceSignedUrls.length > 0 ? (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {claim.evidenceSignedUrls.map((url, i) => (
                    <a
                      key={i}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="block aspect-square overflow-hidden rounded-md border border-[#E5E7EB] bg-[#F3F4F6]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt={`Evidence ${i + 1}`} className="h-full w-full object-cover" />
                    </a>
                  ))}
                </div>
              ) : null}
            </section>

            {/* Privacy-Preserving Claim-Scoped Messaging */}
            <section className="rounded-lg border border-[#E5E7EB] bg-white p-5">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-[#1F2937]">
                    Claim Communication
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Monitored, claim-scoped messaging. Demanding money or favours is strictly prohibited.
                  </p>
                </div>
                <Link href={`/misconduct?claimId=${claim.id}&itemId=${claim.item.id}`}>
                  <Button variant="outline" size="sm">
                    <Flag className="h-3.5 w-3.5 text-[#DC2626]" />
                    Report Misconduct
                  </Button>
                </Link>
              </div>

              <div className="max-h-72 space-y-2.5 overflow-y-auto rounded-md border border-[#E5E7EB] bg-[#F9FAFB] p-3">
                {messages.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#6B7280]">
                    No messages on this claim yet.
                  </p>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-md border border-[#E5E7EB] bg-white p-3 text-sm"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-[#6B7280]">
                        <span>
                          <strong className="text-[#1F2937]">{m.senderName}</strong> ({m.senderRole})
                        </span>
                        <div className="flex items-center gap-2">
                          <span>{new Date(m.createdAt).toLocaleString('en-IN')}</span>
                          {m.senderId !== user?.id && !m.isFlagged ? (
                            <button
                              type="button"
                              onClick={() => void handleReportMessage(m.id)}
                              className="text-[#DC2626] hover:underline cursor-pointer"
                            >
                              Report
                            </button>
                          ) : m.isFlagged ? (
                            <span className="font-medium text-[#D97706]">Flagged</span>
                          ) : null}
                        </div>
                      </div>
                      <p className="mt-1 text-[#1F2937]">{m.body}</p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSendMessage} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={msgBody}
                  onChange={(e) => setMsgBody(e.target.value)}
                  placeholder="Write a message regarding verification or office handover..."
                  className="h-10 flex-1 rounded-md border border-[#E5E7EB] px-3 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
                />
                <Button type="submit" loading={sendingMsg}>
                  <Send className="h-4 w-4" />
                  Send
                </Button>
              </form>
            </section>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
