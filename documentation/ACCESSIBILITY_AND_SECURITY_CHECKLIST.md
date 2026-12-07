# CAMPUS FIND — Accessibility (WCAG 2.2 AA) & Security Verification

## WCAG 2.2 AA Design & Implementation Controls
- **Semantic Landmarks:** Top `<header>` (`Navbar`), `<main>`, `<aside aria-label="Catalogue filters">`, and `<footer>` across all web pages.
- **Accessible Forms:** Explicit `<label htmlFor>`, `aria-invalid`, `aria-describedby` linked error/hint IDs (`apps/web/src/components/ui/Input.tsx`), and `role="alert"` error banners.
- **Keyboard & Focus Visibility:** Global `:focus-visible` `2px solid #2563EB` outline (`globals.css`), Escape-key modal dismissal (`Modal.tsx`), and >= 40px interactive touch targets (`h-10` buttons/inputs).
- **Color Contrast:** `#1F2937` primary text on `#FFFFFF` (>12:1 contrast), `#2563EB` primary controls with white text (>5.1:1 contrast), and restrained semantic badges.

## Security Verification Summary (Phase 6)
Verified by automated Vitest & Supertest checks (`apps/api/tests/security.api.test.ts`):
- Helmet security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`).
- Strict RBAC + MFA enforcement blocking role escalation.
- Parameterized Prisma queries and Zod UUID validation rejecting SQLi-style route payloads.
- Path traversal protection and private-evidence isolation on `/api/v1/media/*`.
- Multer MIME filtering rejecting HTML/script uploads + Sharp EXIF metadata stripping verified on JPEG buffers.
- Note: Full browser Playwright E2E (`apps/web/e2e/campus-find.spec.ts`) and k6 load testing (`infrastructure/load-tests/campus-find-k6.js`) require running live services and target binaries in staging/CI.
