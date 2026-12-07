# CAMPUS FIND — Privacy & Data Retention Policy (DPDP Aligned)

## 1. Purpose & Scope
CAMPUS FIND collects only the minimum personal data required to operate a secure College Lost & Found platform in alignment with India's **Digital Personal Data Protection (DPDP) Act** principles.

## 2. Data Minimization & Collection
- **Account Data:** Full name, verified college email, department, course, year of study, and designation (`STUDENT` / `FACULTY` / `STAFF`). Government ID uploads are **not** collected by default.
- **Public vs. Private Item Data:** Public item listings display only general item attributes, campus location, date, status, and reporter department/display name. Phone numbers, personal addresses, hidden identifying marks, and internal custody bin references are never exposed publicly.
- **Image Privacy:** All uploaded photographs undergo automatic **EXIF/GPS metadata stripping** before storage. Private ownership evidence (receipts, serial references) is stored separately and served strictly via short-lived HMAC-signed URLs.

## 3. Encryption & Access Controls
- Passwords hashed using **Argon2id**.
- Hidden item details, claim verification evidence, custody bin locations, and MFA secrets encrypted at rest using **AES-256-GCM**.
- Role-Based Access Control (RBAC) enforced on every API endpoint, with TOTP MFA required for `SUPER_ADMIN` actions.

## 4. Data Retention Schedule
- **Active Lost/Found Reports:** Retained until returned or archived under college retention policy (default: **90 days** for unclaimed records).
- **Sessions & Verification Tokens:** Expired sessions and OTP tokens purged on schedule.
- **Immutable Audit Logs:** Retained for **365 days** for institutional accountability and anti-theft oversight.

## 5. User Rights & Grievance Redressal
Students and faculty can update their profile (`/profile`), archive eligible open reports, manage non-essential notification preferences, and report misconduct or data misuse directly via `/misconduct` or the College Grievance Officer.
