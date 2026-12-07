'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { NO_FORCED_REWARD_POLICY } from '@campus-find/shared';
import { registerSchema } from '@campus-find/validation';
import { Navbar } from '@/components/layout/Navbar';
import { Button } from '@/components/ui/Button';
import { Input, PasswordInput, Select } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { ApiClientError, apiRequest } from '@/lib/api';

export default function RegisterPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [department, setDepartment] = useState('');
  const [course, setCourse] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState('1st Year');
  const [designation, setDesignation] = useState<'STUDENT' | 'FACULTY'>('STUDENT');
  const [acceptedConductPolicy, setAcceptedConductPolicy] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setServerError(null);

    const payload = {
      fullName,
      email,
      password,
      confirmPassword,
      department,
      course: course || null,
      yearOfStudy: designation === 'STUDENT' ? yearOfStudy : null,
      designation,
      acceptedConductPolicy,
    };

    const parsed = registerSchema.safeParse(payload);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      const flat = parsed.error.flatten().fieldErrors;
      for (const [key, msgs] of Object.entries(flat)) {
        if (msgs && msgs[0]) nextErrors[key] = msgs[0];
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        emailDeliveryStatus: 'PROVIDER_ACCEPTED' | 'FAILED' | 'NOT_CONFIGURED';
        emailDeliveryNote?: string;
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });

      if (res.emailDeliveryStatus === 'PROVIDER_ACCEPTED') {
        showToast('Account created! Check your college email for the 6-digit verification code.', 'success');
      } else {
        showToast(
          res.emailDeliveryNote || 'Account created, but email delivery is not configured yet.',
          'info'
        );
      }
      router.push(
        `/verify-email?email=${encodeURIComponent(parsed.data.email)}&delivery=${encodeURIComponent(res.emailDeliveryStatus)}`
      );
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError('Registration failed. Please check your connection and retry.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-white text-[#1F2937]">
      <Navbar />
      <main className="mx-auto max-w-xl px-4 py-10 sm:px-6">
        <div className="rounded-lg border border-[#E5E7EB] bg-white p-6">
          <div className="mb-6">
            <h1 className="text-xl font-semibold text-[#1F2937]">
              Create your CAMPUS FIND account
            </h1>
            <p className="mt-1 text-sm text-[#6B7280]">
              Students and faculty register with their @rnsit.ac.in email. Lost &amp; Found office staff accounts are provisioned by college administration.
            </p>
          </div>

          {serverError ? (
            <div
              role="alert"
              className="mb-4 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#DC2626]"
            >
              {serverError}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Full name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                error={fieldErrors.fullName}
                placeholder="Aarav Sharma"
              />
              <Select
                label="Designation"
                required
                value={designation}
                onChange={(e) => setDesignation(e.target.value as 'STUDENT' | 'FACULTY')}
                options={[
                  { value: 'STUDENT', label: 'Student' },
                  { value: 'FACULTY', label: 'Teacher / Faculty' },
                ]}
              />
            </div>

            <Input
              label="College email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
              hint="Must be an @rnsit.ac.in address (e.g., student@rnsit.ac.in)"
              placeholder="student@rnsit.ac.in"
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="Department"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                error={fieldErrors.department}
                placeholder="Computer Science"
              />
              <Input
                label="Course / Program"
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                error={fieldErrors.course}
                placeholder="B.Tech"
              />
              {designation === 'STUDENT' ? (
                <Select
                  label="Year of study"
                  value={yearOfStudy}
                  onChange={(e) => setYearOfStudy(e.target.value)}
                  options={[
                    { value: '1st Year', label: '1st Year' },
                    { value: '2nd Year', label: '2nd Year' },
                    { value: '3rd Year', label: '3rd Year' },
                    { value: '4th Year', label: '4th Year' },
                    { value: 'Postgraduate', label: 'Postgraduate' },
                  ]}
                />
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <PasswordInput
                label="Password"
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={fieldErrors.password}
                hint="Minimum 6 characters (longer passwords recommended)"
              />
              <PasswordInput
                label="Confirm password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={fieldErrors.confirmPassword}
              />
            </div>

            <div className="rounded-md border border-[#E5E7EB] bg-[#F3F4F6] p-3.5 text-xs text-[#1F2937]">
              <p className="font-semibold">College Conduct &amp; No-Forced-Reward Policy</p>
              <p className="mt-1 leading-relaxed text-[#6B7280]">{NO_FORCED_REWARD_POLICY}</p>
              <label className="mt-3 flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedConductPolicy}
                  onChange={(e) => setAcceptedConductPolicy(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#2563EB]"
                />
                <span className="font-medium text-[#1F2937]">
                  I agree to follow the College Conduct &amp; No-Forced-Reward Policy.
                </span>
              </label>
              {fieldErrors.acceptedConductPolicy ? (
                <p className="mt-1 text-xs font-medium text-[#DC2626]">
                  {fieldErrors.acceptedConductPolicy}
                </p>
              ) : null}
            </div>

            <Button type="submit" fullWidth loading={submitting}>
              Register &amp; Send Verification Code
            </Button>
          </form>

          <p className="mt-6 border-t border-[#E5E7EB] pt-4 text-center text-sm text-[#6B7280]">
            Already registered?{' '}
            <Link href="/login" className="font-semibold text-[#2563EB] hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
