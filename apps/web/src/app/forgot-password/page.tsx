'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { ApiClientError, apiRequest } from '@/lib/api';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<{
        emailDeliveryStatus: string;
        emailDeliveryNote?: string;
      }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      showToast(
        res.emailDeliveryStatus === 'PROVIDER_ACCEPTED'
          ? 'Reset code sent to your college email.'
          : res.emailDeliveryNote || 'If your email exists, a reset request was processed.',
        'info'
      );
      router.push(`/reset-password?email=${encodeURIComponent(email.trim().toLowerCase())}`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to send reset code.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar />
      <main className="mx-auto max-w-md px-4 py-12 sm:px-6">
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-6">
          <h1 className="text-xl font-semibold text-[#1F2937]">Reset your password</h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Enter your registered college email address to receive a 6-digit reset code.
          </p>
          {error ? (
            <div className="mt-4 rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#DC2626]">
              {error}
            </div>
          ) : null}
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <Input
              label="College email"
              type="email"
              required
              placeholder="student@rnsit.ac.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Button type="submit" fullWidth loading={submitting}>
              Send reset code
            </Button>
          </form>
          <p className="mt-4 text-center text-xs text-[#6B7280]">
            Remembered your password?{' '}
            <Link href="/login" className="font-medium text-[#2563EB] hover:underline">
              Back to sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
