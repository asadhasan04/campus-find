'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { resetPasswordSchema } from '@campus-find/validation';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import { Input, PasswordInput } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { ApiClientError, apiRequest } from '@/lib/api';

function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { showToast } = useToast();

  const [email, setEmail] = useState(params.get('email') || '');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = resetPasswordSchema.safeParse({
      email,
      token,
      newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      setError(firstErr || 'Please check your reset details.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      showToast('Password reset successful. Please sign in.', 'success');
      router.push('/login');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-lg border border-[#E5E7EB] bg-white p-6">
      <h1 className="text-xl font-semibold text-[#1F2937]">Set a new password</h1>
      <p className="mt-1 text-sm text-[#6B7280]">
        All existing sessions will be signed out once your password is updated.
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
        <Input
          label="Reset code"
          required
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
        <PasswordInput
          label="New password"
          required
          autoComplete="new-password"
          hint="Minimum 6 characters (longer passwords recommended)"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
        <PasswordInput
          label="Confirm new password"
          required
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />
        <Button type="submit" fullWidth loading={submitting}>
          Update password
        </Button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar />
      <main className="mx-auto max-w-md px-4 py-12 sm:px-6">
        <Suspense fallback={<div className="h-52 animate-pulse rounded-lg bg-[#F3F4F6]" />}>
          <ResetPasswordForm />
        </Suspense>
      </main>
    </div>
  );
}
