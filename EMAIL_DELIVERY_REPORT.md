# CAMPUS FIND — Email Delivery Report

## 1. Implementation Overview
- **Provider Integrations (`apps/api/src/lib/email.ts`):**
  - Resend REST API (`https://api.resend.com/emails`) when `RESEND_API_KEY` is configured.
  - SMTP via `nodemailer` when `SMTP_HOST` / `SMTP_USER` / `SMTP_PASS` are configured.
- **Database Tracking:** `EmailDeliveryLog` (`email_delivery_logs` table) records every email attempt with status transitions:
  1. `REQUEST_CREATED`
  2. `PROVIDER_ACCEPTED` (with `providerMessageId` from Resend/SMTP)
  3. `DELIVERED` (via `POST /api/v1/webhooks/resend` on `email.delivered`)
  4. `BOUNCED` (via webhook on `email.bounced` / `email.complained`)
  5. `FAILED` (HTTP non-2xx or network error, storing sanitized `failureReason`)
  6. `NOT_CONFIGURED` (when neither Resend nor SMTP credentials are present)
- **Webhook Verification:** `apps/api/src/modules/webhooks/webhooks.routes.ts` verifies `svix-signature` HMAC when `RESEND_WEBHOOK_SECRET` is configured.

## 2. Verification Status

| Check | Status | Details |
| --- | --- | --- |
| Missing/unconfigured API key handling | **Passed** | Verified in Vitest (`auth.api.test.ts`) and live API: returns `emailDeliveryStatus: "NOT_CONFIGURED"` and persists `NOT_CONFIGURED` in `email_delivery_logs` without exposing OTPs or claiming delivery. |
| Resend API live connection & error handling | **Passed** | Tested live `POST /api/v1/auth/register` against `https://api.resend.com/emails` using configured `RESEND_API_KEY` and `onboarding@resend.dev`. Resend responded with HTTP validation error because `onboarding@resend.dev` restricts delivery to the Resend account owner's email until a custom domain is verified at `resend.com/domains`. API recorded `emailDeliveryStatus: "FAILED"` and surfaced the exact provider message cleanly. |
| Resend OTP cooldown & attempt limits | **Passed** | Verified `429 OTP_RESEND_COOLDOWN` (< 60s) and `429 OTP_MAX_ATTEMPTS_EXCEEDED` (5 attempts). |
| Real inbox delivery (`DELIVERED`) to arbitrary `@rnsit.ac.in` addresses | **Blocked by Provider Sandbox Policy** | Requires verifying a sending domain at `resend.com/domains` and setting `RESEND_FROM` to that domain (or configuring SMTP credentials in `apps/api/.env`). Using `onboarding@resend.dev` can send test emails only to the Resend account owner's verified email address. |
