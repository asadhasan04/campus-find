'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { ApiClientError, apiRequest } from '@/lib/api';

function VerifyEmailForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [deliveryStatus, setDeliveryStatus] = useState(searchParams.get('delivery') || '');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiRequest('/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase(), otp: otp.trim() }),
      });
      showToast('College email verified. You can now sign in.', 'success');
      router.push('/login');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (!email.trim()) {
      setError('Enter your college email first.');
      return;
    }
    setResending(true);
    setError(null);
    try {
      const res = await apiRequest<{
        emailDeliveryStatus: 'PROVIDER_ACCEPTED' | 'FAILED' | 'NOT_CONFIGURED' | 'NOT_APPLICABLE';
        emailDeliveryNote?: string;
      }>('/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      setDeliveryStatus(res.emailDeliveryStatus);
      if (res.emailDeliveryStatus === 'PROVIDER_ACCEPTED') {
        showToast('Verification email accepted by provider. Check your college inbox.', 'info');
      } else {
        showToast(
          res.emailDeliveryNote || 'Email provider is not configured on this server.',
          'info'
        );
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not resend code.');
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="rounded-lg border border-[#E5E7EB] bg-white p-6">
      <h1 className="text-xl font-semibold text-[#1F2937]">Verify your college email</h1>
      <p className="mt-1 text-sm text-[#6B7280]">
        Enter the 6-digit verification code sent to your college inbox.
      </p>

      {deliveryStatus === 'NOT_CONFIGURED' ? (
        <div className="mt-4 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]">
          Your account was created, but no email provider is configured yet on this server. Add{' '}
          <code className="font-mono font-semibold">RESEND_API_KEY</code> (or SMTP credentials) in{' '}
          <code className="font-mono font-semibold">apps/api/.env</code>, restart the API, and click{' '}
          <strong>Resend verification code</strong>.
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#DC2626]"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={handleVerify} className="mt-5 space-y-4">
        <Input
          label="College email"
          type="email"
          required
          placeholder="student@rnsit.ac.in"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Input
          label="6-digit verification code"
          inputMode="numeric"
          maxLength={6}
          required
          placeholder="123456"
          value={otp}
          onChange={(e) => setOtp(e.target.value)}
        />
        <Button type="submit" fullWidth loading={submitting}>
          Verify Email
        </Button>
      </form>

      <div className="mt-4 flex justify-center">
        <Button variant="ghost" size="sm" loading={resending} onClick={handleResend}>
          Resend verification code
        </Button>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar />
      <main className="mx-auto max-w-md px-4 py-12 sm:px-6">
        <Suspense fallback={<div className="h-48 animate-pulse rounded-lg bg-[#F3F4F6]" />}>
          <VerifyEmailForm />
        </Suspense>
      </main>
    </div>
  );
}
