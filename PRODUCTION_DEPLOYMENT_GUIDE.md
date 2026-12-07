# CAMPUS FIND — Production Deployment Guide

## 1. Prerequisites
- Linux host or container platform with Docker & Docker Compose (or managed Node.js 22+, PostgreSQL 16+, Redis 7+).
- Verified college email domain(s) and **Resend** account (`RESEND_API_KEY`, `RESEND_FROM`, `RESEND_WEBHOOK_SECRET`).
- Object storage bucket (Cloudinary or S3-compatible private bucket) for multi-instance media persistence.
- Firebase Cloud Messaging (`FCM_*`) and Apple Push Notification service (`APNS_*`) credentials.
- TLS certificates and WAF/DDoS protection (e.g., Cloudflare + Nginx).

## 2. Environment Setup
1. Copy `.env.example` to `apps/api/.env`. Never commit `.env`.
2. Populate strong secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY`), `NODE_ENV=production`, `DATABASE_URL`, `REDIS_URL`, `CORS_ORIGINS`, `ALLOWED_EMAIL_DOMAINS`, and provider keys.

## 3. Database Migration & Constraints
```bash
npm ci
npm run build:packages
npm run db:generate
npx prisma migrate deploy --workspace=@campus-find/api
psql "$DATABASE_URL" -f infrastructure/postgres/constraints-and-audit.sql
npm run db:seed
```

## 4. Launch Stack
```bash
docker compose -f infrastructure/docker-compose.yml up -d --build
```
Verify readiness: `GET https://<api-domain>/api/v1/health` -> HTTP `200`.

## 5. Automated Backups & Monitoring
- Schedule `infrastructure/backup/backup-postgres.sh` daily and `infrastructure/backup/restore-verify.sh` weekly against a staging verification database.
- Monitor `GET /api/v1/admin/security` and `GET /api/v1/admin/audit-logs` for lockouts, failed logins, and refresh token reuse alerts.
