'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import type { AuthUserDTO } from '@campus-find/types';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/context/AuthContext';
import { ApiClientError, apiRequest } from '@/lib/api';

export default function ProfilePage() {
  const router = useRouter();
  const { user, loading: authLoading, setSessionUser } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('');
  const [course, setCourse] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState('');
  const [saving, setSaving] = useState(false);

  const [mfaSetup, setMfaSetup] = useState<{ secret: string; otpauthUri: string } | null>(
    null
  );
  const [mfaCode, setMfaCode] = useState('');
  const [enablingMfa, setEnablingMfa] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
      return;
    }
    if (user) {
      setFullName(user.fullName);
      setDepartment(user.department);
      setCourse(user.course ?? '');
      setYearOfStudy(user.yearOfStudy ?? '');
    }
  }, [authLoading, user, router]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await apiRequest<AuthUserDTO>('/users/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          department,
          course: course || null,
          yearOfStudy: yearOfStudy || null,
        }),
      });
      setSessionUser(updated);
      showToast('Profile updated', 'success');
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleInitMfa() {
    try {
      const data = await apiRequest<{ secret: string; otpauthUri: string }>('/auth/mfa/setup', {
        method: 'POST',
      });
      setMfaSetup(data);
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : 'Could not initialize MFA', 'error');
    }
  }

  async function handleVerifyMfa(e: React.FormEvent) {
    e.preventDefault();
    setEnablingMfa(true);
    try {
      await apiRequest('/auth/mfa/verify', {
        method: 'POST',
        body: JSON.stringify({ code: mfaCode.trim() }),
      });
      if (user) setSessionUser({ ...user, mfaEnabled: true });
      setMfaSetup(null);
      setMfaCode('');
      showToast('Multi-factor authentication enabled', 'success');
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : 'Invalid MFA code', 'error');
    } finally {
      setEnablingMfa(false);
    }
  }

  if (authLoading || !user) return null;

  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar />
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-4">
            <div>
              <h1 className="text-xl font-semibold text-[#1F2937]">My Account Profile</h1>
              <p className="text-sm text-[#6B7280]">{user.email}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge label={user.role} tone="primary" />
              <Badge
                label={user.emailVerified ? 'Verified College Email' : 'Unverified'}
                tone={user.emailVerified ? 'success' : 'warning'}
              />
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
            <Input
              label="Full name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="Department"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />
              <Input
                label="Course"
                value={course}
                onChange={(e) => setCourse(e.target.value)}
              />
              <Input
                label="Year of study"
                value={yearOfStudy}
                onChange={(e) => setYearOfStudy(e.target.value)}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" loading={saving}>
                Save changes
              </Button>
            </div>
          </form>
        </div>

        {/* MFA Security Card */}
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#2563EB]" />
              <h2 className="text-base font-semibold text-[#1F2937]">
                Two-Factor Authentication (TOTP)
              </h2>
            </div>
            <Badge
              label={user.mfaEnabled ? 'Enabled' : 'Not enabled'}
              tone={user.mfaEnabled ? 'success' : 'neutral'}
            />
          </div>
          <p className="mt-1 text-sm text-[#6B7280]">
            Required for privileged administrative accounts and recommended for all users.
          </p>

          {!user.mfaEnabled && !mfaSetup ? (
            <Button variant="outline" size="sm" className="mt-4" onClick={() => void handleInitMfa()}>
              Set up authenticator app
            </Button>
          ) : null}

          {mfaSetup ? (
            <form onSubmit={handleVerifyMfa} className="mt-4 space-y-3 rounded-md border border-[#E5E7EB] bg-[#F3F4F6] p-4">
              <p className="text-xs text-[#1F2937]">
                Add this secret key to your authenticator app:
              </p>
              <code className="block rounded border border-[#E5E7EB] bg-white px-3 py-2 font-mono text-xs text-[#1F2937]">
                {mfaSetup.secret}
              </code>
              <Input
                label="Enter 6-digit code to verify"
                inputMode="numeric"
                maxLength={6}
                required
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
              />
              <Button type="submit" size="sm" loading={enablingMfa}>
                Confirm &amp; Enable MFA
              </Button>
            </form>
          ) : null}
        </div>
      </main>
      <Footer />
    </div>
  );
}
