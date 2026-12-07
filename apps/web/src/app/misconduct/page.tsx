'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Flag } from 'lucide-react';
import { NO_FORCED_REWARD_POLICY } from '@campus-find/shared';
import type { MisconductCategory, MisconductStatus } from '@campus-find/types';
import { createMisconductSchema } from '@campus-find/validation';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Badge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/context/AuthContext';
import { ApiClientError, apiRequest } from '@/lib/api';

interface MyComplaint {
  id: string;
  reportCode: string;
  category: MisconductCategory;
  description: string;
  status: MisconductStatus;
  resolution: string | null;
  createdAt: string;
}

function MisconductContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [category, setCategory] = useState<MisconductCategory>('REWARD_DEMAND');
  const [description, setDescription] = useState('');
  const [targetItemId, setTargetItemId] = useState(params.get('itemId') || '');
  const [targetClaimId, setTargetClaimId] = useState(params.get('claimId') || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [myReports, setMyReports] = useState<MyComplaint[]>([]);

  const loadMyComplaints = useCallback(async () => {
    if (!user) return;
    try {
      const rows = await apiRequest<MyComplaint[]>('/misconduct/my');
      setMyReports(rows);
    } catch {
      setMyReports([]);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
      return;
    }
    if (user) void loadMyComplaints();
  }, [authLoading, user, router, loadMyComplaints]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = createMisconductSchema.safeParse({
      category,
      description,
      targetItemId: targetItemId.trim() || null,
      targetClaimId: targetClaimId.trim() || null,
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setError(flat.description?.[0] || 'Check the complaint fields and try again.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ reportCode: string }>('/misconduct', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      showToast(`Complaint ${res.reportCode} submitted for moderator review`, 'success');
      setDescription('');
      void loadMyComplaints();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-6">
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-6">
        <div className="flex items-center gap-2">
          <Flag className="h-5 w-5 text-[#DC2626]" />
          <h1 className="text-xl font-semibold text-[#1F2937]">
            Report Misconduct or Policy Violation
          </h1>
        </div>
        <p className="mt-1 text-sm text-[#6B7280]">{NO_FORCED_REWARD_POLICY}</p>

        {error ? (
          <div className="mt-4 rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#DC2626]">
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <Select
            label="Complaint category"
            required
            value={category}
            onChange={(e) => setCategory(e.target.value as MisconductCategory)}
            options={[
              { value: 'REWARD_DEMAND', label: 'Money or reward demand' },
              { value: 'HARASSMENT', label: 'Harassment' },
              { value: 'THREATS', label: 'Threats or coercion' },
              { value: 'REFUSAL_TO_RETURN', label: 'Refusal to return belongings' },
              { value: 'FAKE_REPORT', label: 'Fake found/lost report' },
              { value: 'SUSPICIOUS_BEHAVIOUR', label: 'Suspicious behaviour / repeated fake claims' },
              { value: 'OTHER', label: 'Other policy violation' },
            ]}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Related Item UUID (optional)"
              value={targetItemId}
              onChange={(e) => setTargetItemId(e.target.value)}
            />
            <Input
              label="Related Claim UUID (optional)"
              value={targetClaimId}
              onChange={(e) => setTargetClaimId(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[#1F2937]">
              Incident description <span className="text-[#DC2626]">*</span>
            </label>
            <textarea
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened, including dates and relevant context. Complaints are fairly reviewed by campus moderators."
              className="w-full rounded-md border border-[#E5E7EB] p-3 text-sm text-[#1F2937] focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" loading={submitting}>
              Submit Misconduct Report
            </Button>
          </div>
        </form>
      </div>

      <section className="rounded-lg border border-[#E5E7EB] bg-white p-6">
        <h2 className="mb-4 text-base font-semibold text-[#1F2937]">My Filed Complaints</h2>
        {myReports.length === 0 ? (
          <p className="text-sm text-[#6B7280]">No complaints filed.</p>
        ) : (
          <ul className="divide-y divide-[#E5E7EB]">
            {myReports.map((r) => (
              <li key={r.id} className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#6B7280]">
                    {r.reportCode} • {r.category.replace(/_/g, ' ')}
                  </span>
                  <Badge
                    label={r.status}
                    tone={
                      r.status === 'RESOLVED'
                        ? 'success'
                        : r.status === 'ESCALATED'
                          ? 'error'
                          : 'warning'
                    }
                  />
                </div>
                <p className="mt-1 text-sm text-[#1F2937]">{r.description}</p>
                {r.resolution ? (
                  <p className="mt-1 text-xs text-[#6B7280]">
                    <strong>Resolution:</strong> {r.resolution}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function MisconductPage() {
  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar />
      <main>
        <Suspense fallback={<div className="mx-auto max-w-4xl p-8"><div className="h-48 animate-pulse rounded-lg bg-[#F3F4F6]" /></div>}>
          <MisconductContent />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
