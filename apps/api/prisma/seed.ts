import { PrismaClient, RoleName } from '@prisma/client';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_LOCATIONS,
  DEFAULT_MATCH_THRESHOLD,
  DEFAULT_MATCH_WEIGHTS,
} from '@campus-find/shared';

const prisma = new PrismaClient();

const ROLE_DEFINITIONS: Array<{
  name: RoleName;
  description: string;
  permissions: string[];
}> = [
  {
    name: 'STUDENT',
    description: 'Verified college student who can report items, search, claim, and file misconduct reports.',
    permissions: ['items:create', 'items:read', 'claims:create', 'claims:read_own', 'misconduct:create'],
  },
  {
    name: 'FACULTY',
    description: 'College faculty member with reporting, search, and claim capabilities.',
    permissions: ['items:create', 'items:read', 'claims:create', 'claims:read_own', 'misconduct:create'],
  },
  {
    name: 'STAFF',
    description: 'Lost & Found office staff managing physical custody, verification, and item handovers.',
    permissions: [
      'items:create',
      'items:read',
      'custody:manage',
      'claims:review',
      'claims:handover',
      'misconduct:create',
    ],
  },
  {
    name: 'MODERATOR',
    description: 'Campus trust & safety moderator investigating misconduct, fake claims, and abusive users.',
    permissions: [
      'items:read',
      'items:moderate',
      'misconduct:review',
      'users:restrict',
    ],
  },
  {
    name: 'SUPER_ADMIN',
    description: 'College administrator with full platform governance, analytics, RBAC, and audit log access.',
    permissions: ['*'],
  },
];

async function main() {
  console.log('Seeding CAMPUS FIND reference taxonomy and RBAC roles...');

  for (const role of ROLE_DEFINITIONS) {
    await prisma.role.upsert({
      where: { name: role.name },
      update: {
        description: role.description,
        permissions: role.permissions,
      },
      create: {
        name: role.name,
        description: role.description,
        permissions: role.permissions,
      },
    });
  }

  for (const cat of DEFAULT_CATEGORIES) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, isHighValue: cat.isHighValue },
      create: {
        name: cat.name,
        slug: cat.slug,
        isHighValue: cat.isHighValue,
      },
    });
  }

  for (const loc of DEFAULT_LOCATIONS) {
    await prisma.location.upsert({
      where: { slug: loc.slug },
      update: {
        name: loc.name,
        building: loc.building,
        zone: loc.zone,
      },
      create: {
        name: loc.name,
        slug: loc.slug,
        building: loc.building,
        zone: loc.zone,
      },
    });
  }

  await prisma.platformSetting.upsert({
    where: { key: 'matching.config' },
    update: {},
    create: {
      key: 'matching.config',
      value: {
        weights: DEFAULT_MATCH_WEIGHTS,
        threshold: DEFAULT_MATCH_THRESHOLD,
      },
      description: 'Configurable rule-based item matching weights and threshold',
    },
  });

  await prisma.platformSetting.upsert({
    where: { key: 'retention.policy' },
    update: {},
    create: {
      key: 'retention.policy',
      value: {
        archiveUnclaimedAfterDays: 90,
        auditLogRetentionDays: 365,
      },
      description: 'College item and audit log retention schedule',
    },
  });

  console.log('Seed completed cleanly.');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
