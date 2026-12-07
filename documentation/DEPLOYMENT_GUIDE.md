# CAMPUS FIND — Production Deployment Guide

## 1. Environments
CAMPUS FIND supports three isolated environments:
- **Development:** Local Node.js + PostgreSQL + Redis + Expo Go.
- **Staging:** Pre-production college test instance using staging `DATABASE_URL`, `REDIS_URL`, and `eas.json` `staging` profile.
- **Production:** Hardened containerized deployment (`infrastructure/docker-compose.yml`) behind HTTPS TLS termination, WAF/DDoS protection (Cloudflare or institution WAF), and managed PostgreSQL.

## 2. Environment Configuration (Secrets Management)
Copy `.env.example` to `apps/api/.env` (never commit `.env` files to Git):
- Set `NODE_ENV=production`
- Generate unique 64-byte secrets for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`
- Generate a 32-byte (64 hex chars) `ENCRYPTION_KEY`
- Set `ALLOWED_EMAIL_DOMAINS` to your college's verified domains
- Configure `DATABASE_URL`, `REDIS_URL`, `SMTP_*`, `CLOUDINARY_*` (or S3 private bucket), `FCM_*`, and `APNS_*`.

## 3. Database Migration & Safety Constraints
```bash
npm run db:generate
npx prisma migrate deploy --workspace=@campus-find/api
psql "$DATABASE_URL" -f infrastructure/postgres/constraints-and-audit.sql
npm run db:seed
```
`constraints-and-audit.sql` enforces:
1. Partial unique index preventing more than one `APPROVED` claim per item.
2. PostgreSQL trigger preventing `UPDATE` or `DELETE` on `audit_logs`.

## 4. Container Deployment & Health Checks
```bash
docker compose -f infrastructure/docker-compose.yml up -d --build
```
- API readiness probe: `GET /api/v1/health` (returns HTTP `200` when PostgreSQL responds, `503` otherwise).
- OpenAPI specification: `GET /api/docs` and `GET /api/docs.json`.

## 5. Mobile Builds (Android & iOS)
EAS build profiles are defined in `apps/mobile/eas.json`:
```bash
# Android production AAB
eas build --platform android --profile production

# iOS production IPA
eas build --platform ios --profile production
```
### Declared Mobile Permissions
- **Android (`app.json`):** `CAMERA` (item photography), `POST_NOTIFICATIONS` (match & claim status alerts).
- **iOS (`Info.plist`):** `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`.

> **Note:** Neither Android nor iOS builds have been submitted to Google Play or Apple App Store yet; complete college store accounts, app icons, splash assets, and privacy URLs prior to submission.
