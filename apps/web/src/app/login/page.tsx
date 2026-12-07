'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import type { AuthUserDTO } from '@campus-find/types';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import { Input, PasswordInput } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/context/AuthContext';
import { ApiClientError, apiRequest } from '@/lib/api';

interface LoginResponse {
  user: AuthUserDTO;
  accessToken: string;
  mfaSetupRecommended?: boolean;
}

export default function LoginPage() {
  const router = useRouter();
  const { setSessionUser } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const result = await apiRequest<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          ...(mfaRequired && mfaCode ? { mfaCode: mfaCode.trim() } : {}),
        }),
      });

      setSessionUser(result.user, result.accessToken);
      showToast(`Welcome back, ${result.user.fullName}`, 'success');
      router.push('/');
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === 'MFA_CODE_REQUIRED') {
          setMfaRequired(true);
          setError('Enter the 6-digit authenticator code for your account.');
        } else if (err.code === 'EMAIL_NOT_VERIFIED') {
          router.push(`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`);
        } else {
          setError(err.message);
        }
      } else {
        setError('Unable to sign in right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar />
      <main className="mx-auto max-w-md px-4 py-12 sm:px-6">
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-6">
          <div className="mb-6">
            <h1 className="text-xl font-semibold text-[#1F2937]">
              Sign in to CAMPUS FIND
            </h1>
            <p className="mt-1 text-sm text-[#6B7280]">
              Use your RNSIT college email address (e.g. student@rnsit.ac.in) to manage reports and claims.
            </p>
          </div>

          {error ? (
            <div
              role="alert"
              className="mb-4 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#DC2626]"
            >
              {error}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="College email"
              type="email"
              required
              autoComplete="email"
              placeholder="student@rnsit.ac.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <PasswordInput
              label="Password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {mfaRequired ? (
              <div className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF] p-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[#2563EB]">
                  <ShieldCheck className="h-4 w-4" />
                  Multi-Factor Authentication Required
                </div>
                <Input
                  label="6-digit authenticator code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  placeholder="123456"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                />
              </div>
            ) : null}

            <div className="flex items-center justify-between text-xs">
              <Link href="/forgot-password" className="font-medium text-[#2563EB] hover:underline">
                Forgot password?
              </Link>
              <Link href="/verify-email" className="text-[#6B7280] hover:text-[#1F2937]">
                Verify email
              </Link>
            </div>

            <Button type="submit" fullWidth loading={submitting}>
              Sign in
            </Button>
          </form>

          <p className="mt-6 border-t border-[#E5E7EB] pt-4 text-center text-sm text-[#6B7280]">
            New to CAMPUS FIND?{' '}
            <Link href="/register" className="font-semibold text-[#2563EB] hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
