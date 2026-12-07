import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { computeTotpCode, generateNumericOtp, hashPassword, sha256 } from '../src/lib/crypto.js';
import { prisma } from '../src/lib/prisma.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

interface PerfStats {
  concurrency: number;
  totalRequests: number;
  succeeded: number;
  failed: number;
  minMs: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  rps: number;
}

async function runConcurrencyBenchmark(
  baseUrl: string,
  concurrency: number,
  requestsPerWorker: number
): Promise<PerfStats> {
  const latencies: number[] = [];
  let succeeded = 0;
  let failed = 0;
  const startAll = performance.now();

  const workers = Array.from({ length: concurrency }, async (_, workerIdx) => {
    for (let i = 0; i < requestsPerWorker; i++) {
      const endpoint =
        (workerIdx + i) % 3 === 0
          ? '/api/v1/health'
          : (workerIdx + i) % 3 === 1
            ? '/api/v1/taxonomy/categories'
            : '/api/v1/items?page=1&limit=18';

      const t0 = performance.now();
      try {
        const res = await fetch(`${baseUrl}${endpoint}`);
        const dt = performance.now() - t0;
        latencies.push(dt);
        if (res.ok) succeeded++;
        else failed++;
      } catch {
        latencies.push(performance.now() - t0);
        failed++;
      }
    }
  });

  await Promise.all(workers);
  const totalSec = (performance.now() - startAll) / 1000;
  latencies.sort((a, b) => a - b);

  const pick = (pct: number) =>
    latencies[Math.min(latencies.length - 1, Math.floor((pct / 100) * latencies.length))] ?? 0;

  return {
    concurrency,
    totalRequests: latencies.length,
    succeeded,
    failed,
    minMs: Number((latencies[0] ?? 0).toFixed(1)),
    p50Ms: Number(pick(50).toFixed(1)),
    p95Ms: Number(pick(95).toFixed(1)),
    maxMs: Number((latencies[latencies.length - 1] ?? 0).toFixed(1)),
    rps: Number((latencies.length / totalSec).toFixed(1)),
  };
}

async function main() {
  const app = createApp();
  let server = app.listen(0);
  let port = (server.address() as { port: number }).port;
  let baseUrl = `http://127.0.0.1:${port}`;

  const results: Record<string, unknown> = {};

  try {
    // 1. Verify Health & Seeded Taxonomy
    const health = await fetch(`${baseUrl}/api/v1/health`).then((r) => r.json());
    const cats = await fetch(`${baseUrl}/api/v1/taxonomy/categories`).then((r) => r.json());
    const locs = await fetch(`${baseUrl}/api/v1/taxonomy/locations`).then((r) => r.json());

    if (!health.success || cats.data.length === 0 || locs.data.length === 0) {
      throw new Error('Health or taxonomy check failed');
    }
    const categoryId = cats.data.find((c: { slug: string }) => c.slug === 'wallets-and-money')?.id ?? cats.data[0].id;
    const locationId = locs.data.find((l: { slug: string }) => l.slug === 'library')?.id ?? locs.data[0].id;

    // 2. Register Student A & Finder B via real HTTP + PostgreSQL using @rnsit.ac.in
    const ts = Date.now();
    const emailA = `student.a.${ts}@rnsit.ac.in`;
    const emailB = `student.b.${ts}@rnsit.ac.in`;
    // Keep staff/admin on legacy/administrative domain to confirm privileged login is not locked out
    const emailStaff1 = `audit.staff1.${ts}@college.edu`;
    const emailStaff2 = `audit.staff2.${ts}@college.edu`;
    const emailAdmin = `audit.admin.${ts}@college.edu`;
    const password6 = 'abc123';
    const passwordLong = 'AuditStrongPass@2026LongerThanSix!';
    const password = passwordLong;

    // Verify unsupported domain & <6 char password are rejected
    const badDomainReg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Rejected Domain',
        email: `rejected.${ts}@college.edu`,
        password: password6,
        confirmPassword: password6,
        department: 'CSE',
        designation: 'STUDENT',
        acceptedConductPolicy: true,
      }),
    });
    const shortPassReg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Short Pass',
        email: `short.${ts}@rnsit.ac.in`,
        password: '12345',
        confirmPassword: '12345',
        department: 'CSE',
        designation: 'STUDENT',
        acceptedConductPolicy: true,
      }),
    });

    const regA = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Audit Student A',
        email: `  ${emailA.toUpperCase()}  `,
        password: password6,
        confirmPassword: password6,
        department: 'Computer Science',
        course: 'B.Tech',
        yearOfStudy: '3rd Year',
        designation: 'STUDENT',
        acceptedConductPolicy: true,
      }),
    }).then((r) => r.json());

    const regB = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Audit Finder B',
        email: emailB,
        password: passwordLong,
        confirmPassword: passwordLong,
        department: 'Physics',
        designation: 'STUDENT',
        acceptedConductPolicy: true,
      }),
    }).then((r) => r.json());

    // Verify 60s resend cooldown triggers immediately
    const cooldownRes = await fetch(`${baseUrl}/api/v1/auth/resend-verification`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailA }),
    });

    // Verify wrong OTP fails and increments attemptCount, then test real OTP verification via controlled test token
    const badOtpRes = await fetch(`${baseUrl}/api/v1/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailA, otp: '000000' }),
    });

    // Issue controlled test OTP directly in DB for deterministic verification test
    const testOtpA = generateNumericOtp(6);
    await prisma.verificationToken.create({
      data: {
        userId: regA.data.user.id,
        purpose: 'EMAIL_VERIFICATION',
        tokenHash: sha256(testOtpA),
        expiresAt: new Date(Date.now() + 300_000),
      },
    });
    const verifyARes = await fetch(`${baseUrl}/api/v1/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailA, otp: testOtpA }),
    });
    // Mark Finder B verified in DB as well
    await prisma.user.update({
      where: { id: regB.data.user.id },
      data: { emailVerified: true, emailVerifiedAt: new Date() },
    });

    // Provision Staff 1, Staff 2, and Super Admin in DB for RBAC & two-person handover verification
    const [staffRole, adminRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { name: 'STAFF' } }),
      prisma.role.findUniqueOrThrow({ where: { name: 'SUPER_ADMIN' } }),
    ]);
    const pwHash = await hashPassword(password);
    const [staff1, staff2, admin] = await Promise.all([
      prisma.user.create({
        data: {
          fullName: 'Audit Staff One',
          email: emailStaff1,
          passwordHash: pwHash,
          department: 'Lost & Found Office',
          designation: 'STAFF',
          roleId: staffRole.id,
          emailVerified: true,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          fullName: 'Audit Staff Two',
          email: emailStaff2,
          passwordHash: pwHash,
          department: 'Lost & Found Office',
          designation: 'STAFF',
          roleId: staffRole.id,
          emailVerified: true,
          emailVerifiedAt: new Date(),
        },
      }),
      prisma.user.create({
        data: {
          fullName: 'Audit Super Admin',
          email: emailAdmin,
          passwordHash: pwHash,
          department: 'Administration',
          designation: 'STAFF',
          roleId: adminRole.id,
          emailVerified: true,
          emailVerifiedAt: new Date(),
        },
      }),
    ]);

    // 3. Logins (including 6-char password, wrong password, and long password)
    const wrongPassLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailA, password: 'wrongpassword' }),
    });

    const loginA = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `  ${emailA.toUpperCase()} `, password: password6 }),
    }).then((r) => r.json());

    const loginB = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailB, password }),
    }).then((r) => r.json());

    const loginStaff1 = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailStaff1, password }),
    }).then((r) => r.json());

    const loginAdminNoMfa = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailAdmin, password }),
    }).then((r) => r.json());

    // Admin without MFA must be blocked from /admin/dashboard
    const adminBlockedRes = await fetch(`${baseUrl}/api/v1/admin/dashboard`, {
      headers: { Authorization: `Bearer ${loginAdminNoMfa.data.accessToken}` },
    });

    // Enroll MFA for Admin and re-login with TOTP
    const mfaInit = await fetch(`${baseUrl}/api/v1/auth/mfa/setup`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${loginAdminNoMfa.data.accessToken}` },
    }).then((r) => r.json());
    const totpCode = computeTotpCode(mfaInit.data.secret);
    await fetch(`${baseUrl}/api/v1/auth/mfa/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginAdminNoMfa.data.accessToken}`,
      },
      body: JSON.stringify({ code: totpCode }),
    });
    const loginAdminMfa = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: emailAdmin,
        password,
        mfaCode: computeTotpCode(mfaInit.data.secret),
      }),
    }).then((r) => r.json());

    const adminAllowedRes = await fetch(`${baseUrl}/api/v1/admin/dashboard`, {
      headers: { Authorization: `Bearer ${loginAdminMfa.data.accessToken}` },
    });

    // 4. Full Lost + Found + EXIF-stripped Image Upload + Search + Matching + Claim + Custody + Handover
    const lostItem = await fetch(`${baseUrl}/api/v1/items/lost`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginA.data.accessToken}`,
      },
      body: JSON.stringify({
        title: 'Black leather wallet',
        categoryId,
        locationId,
        occurredAt: new Date().toISOString(),
        description: 'Black leather wallet lost near central library entrance.',
        hiddenIdentifyingDetails: 'Metro card ending 7741 inside',
        contactPreference: 'IN_APP_ONLY',
      }),
    }).then((r) => r.json());

    const foundItem = await fetch(`${baseUrl}/api/v1/items/found`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginB.data.accessToken}`,
      },
      body: JSON.stringify({
        title: 'Black leather wallet found',
        categoryId,
        locationId,
        occurredAt: new Date().toISOString(),
        description: 'Found black leather wallet near central library stairs.',
        hiddenIdentifyingDetails: 'Contains metro card 7741',
        custodySituation: 'DEPOSITED_AT_OFFICE',
        acceptedConductPolicy: true,
        isHighValue: true,
      }),
    }).then((r) => r.json());

    // Upload JPEG with EXIF metadata
    const jpegBuf = await sharp({
      create: { width: 40, height: 40, channels: 3, background: { r: 37, g: 99, b: 235 } },
    })
      .withMetadata({ exif: { IFD0: { Artist: 'PrivateExifShouldBeStripped' } } })
      .jpeg()
      .toBuffer();

    const uploadForm = new FormData();
    uploadForm.append('visibility', 'PUBLIC');
    uploadForm.append('images', new Blob([jpegBuf], { type: 'image/jpeg' }), 'wallet.jpg');
    const uploadRes = await fetch(`${baseUrl}/api/v1/items/${foundItem.data.id}/images`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${loginB.data.accessToken}` },
      body: uploadForm,
    }).then((r) => r.json());

    const uploadedImageUrl = uploadRes.data[0].url as string;
    const mediaFetch = await fetch(uploadedImageUrl.replace('http://localhost:4000', baseUrl));

    // Allow microtask matching to finish
    await new Promise((r) => setTimeout(r, 250));
    const matchesRes = await fetch(`${baseUrl}/api/v1/items/${lostItem.data.id}/matches`, {
      headers: { Authorization: `Bearer ${loginA.data.accessToken}` },
    }).then((r) => r.json());

    // Staff confirms physical custody
    const custodyIntake = await fetch(`${baseUrl}/api/v1/custody`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginStaff1.data.accessToken}`,
      },
      body: JSON.stringify({
        itemId: foundItem.data.id,
        storageReference: 'Vault-A-12',
        twoPersonRequired: true,
      }),
    }).then((r) => r.json());

    // Student A submits claim
    const claimRes = await fetch(`${baseUrl}/api/v1/claims`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginA.data.accessToken}`,
      },
      body: JSON.stringify({
        itemId: foundItem.data.id,
        identifyingDescription: 'Has my transit pass ending 7741 inside.',
      }),
    }).then((r) => r.json());

    // Staff approves claim transactionally
    const approvedClaim = await fetch(`${baseUrl}/api/v1/claims/${claimRes.data.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginStaff1.data.accessToken}`,
      },
      body: JSON.stringify({
        status: 'APPROVED',
        reviewNotes: 'Verified transit card suffix with physical item.',
      }),
    }).then((r) => r.json());

    // High-value handover without 2nd verifier must fail (400), then succeed with Staff 2
    const singleHandoverRes = await fetch(`${baseUrl}/api/v1/custody/handover`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginStaff1.data.accessToken}`,
      },
      body: JSON.stringify({
        claimId: claimRes.data.id,
        collectionAuthCode: approvedClaim.data.collectionAuthCode,
        recipientIdentityVerified: true,
      }),
    });

    const dualHandoverRes = await fetch(`${baseUrl}/api/v1/custody/handover`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginStaff1.data.accessToken}`,
      },
      body: JSON.stringify({
        claimId: claimRes.data.id,
        collectionAuthCode: approvedClaim.data.collectionAuthCode,
        recipientIdentityVerified: true,
        secondVerifierStaffId: staff2.id,
      }),
    });

    // 5. Audit log immutability trigger test at PostgreSQL level
    let auditTriggerBlocked = false;
    try {
      await prisma.$executeRawUnsafe(`UPDATE audit_logs SET action = 'TAMPERED'`);
    } catch {
      auditTriggerBlocked = true;
    }

    // 6. Logout + Server Restart Persistence Test
    await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${loginA.data.accessToken}` },
    });
    const afterLogoutMe = await fetch(`${baseUrl}/api/v1/users/me`, {
      headers: { Authorization: `Bearer ${loginA.data.accessToken}` },
    });

    // Restart HTTP server and re-verify records + image persist
    await new Promise<void>((resolve) => server.close(() => resolve()));
    server = app.listen(0);
    port = (server.address() as { port: number }).port;
    baseUrl = `http://127.0.0.1:${port}`;

    const persistedItem = await fetch(`${baseUrl}/api/v1/items/${foundItem.data.id}`).then((r) => r.json());
    const persistedMedia = await fetch(uploadedImageUrl.replace('http://localhost:4000', baseUrl));
    const persistedMeAfterLogout = await fetch(`${baseUrl}/api/v1/users/me`, {
      headers: { Authorization: `Bearer ${loginA.data.accessToken}` },
    });

    // 7. Live Concurrency Benchmarks (50 and 100 concurrent users)
    const perf50 = await runConcurrencyBenchmark(baseUrl, 50, 5);
    const perf100 = await runConcurrencyBenchmark(baseUrl, 100, 4);

    results.workflow = {
      healthOk: health.success,
      rejectedUnsupportedDomainStatus: badDomainReg.status,
      rejectedShortPasswordStatus: shortPassReg.status,
      normalizedRnsitEmail: regA.data.user.email,
      wrongPasswordLoginStatus: wrongPassLogin.status,
      rnsitSixCharLoginOk: Boolean(loginA.data?.accessToken),
      rnsitLongPasswordLoginOk: Boolean(loginB.data?.accessToken),
      privilegedNonRnsitStaffLoginOk: Boolean(loginStaff1.data?.accessToken),
      emailDeliveryStatusRecorded: regA.data.emailDeliveryStatus,
      resendCooldownStatus: cooldownRes.status,
      badOtpStatus: badOtpRes.status,
      verifyEmailStatus: verifyARes.status,
      adminBlockedWithoutMfa: adminBlockedRes.status,
      adminAllowedWithMfa: adminAllowedRes.status,
      foundInitialStatus: foundItem.data.status,
      foundInCustodyBeforeStaff: foundItem.data.inCollegeCustody,
      mediaStatusAfterUpload: mediaFetch.status,
      matchesGeneratedCount: matchesRes.data.length,
      custodyCode: custodyIntake.data.custodyCode,
      claimApprovedCode: Boolean(approvedClaim.data.collectionAuthCode),
      singleVerifierBlockedStatus: singleHandoverRes.status,
      dualVerifierHandoverStatus: dualHandoverRes.status,
      auditTriggerBlockedUpdate: auditTriggerBlocked,
      afterLogoutStatus: afterLogoutMe.status,
      persistedAfterRestartStatus: persistedItem.data.status,
      persistedMediaStatus: persistedMedia.status,
      revokedSessionAfterRestartStatus: persistedMeAfterLogout.status,
    };
    results.performance = { perf50, perf100 };

    // Note: Users with audit_logs rows are intentionally preserved because trg_audit_logs_no_update blocks deletion
    // Restrict synthetic test accounts cleanly instead of deleting audited records
    await prisma.notification.deleteMany({
      where: { userId: { in: [regA.data.user.id, regB.data.user.id, staff1.id, staff2.id, admin.id] } },
    });
    await prisma.emailDeliveryLog.deleteMany({
      where: { recipientEmail: { in: [emailA, emailB] } },
    });
    await prisma.custodyRecord.deleteMany({ where: { itemId: foundItem.data.id } });
    await prisma.claim.deleteMany({ where: { itemId: foundItem.data.id } });
    await prisma.itemStatusHistory.deleteMany({ where: { itemId: { in: [lostItem.data.id, foundItem.data.id] } } });
    await prisma.match.deleteMany({ where: { lostItemId: lostItem.data.id } });
    await prisma.item.deleteMany({ where: { id: { in: [lostItem.data.id, foundItem.data.id] } } });
    await prisma.user.updateMany({
      where: { id: { in: [regA.data.user.id, regB.data.user.id, staff1.id, staff2.id, admin.id] } },
      data: { isRestricted: true, restrictedReason: 'Synthetic audit test cleanup' },
    });

    console.log(JSON.stringify(results, null, 2));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Live verification failed:', err);
  process.exit(1);
});
