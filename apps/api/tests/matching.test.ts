import { describe, expect, it } from 'vitest';
import { computeItemMatchScore, DEFAULT_MATCH_THRESHOLD } from '@campus-find/shared';

describe('Rule-based smart item matching', () => {
  it('scores high on matching black wallet near library on same date', () => {
    const result = computeItemMatchScore(
      {
        title: 'Black wallet',
        description: 'Black wallet lost near the central library entrance',
        categoryId: 'cat-wallet',
        locationId: 'loc-library',
        locationZone: 'Central Campus',
        occurredAt: new Date('2026-12-07T10:00:00Z'),
      },
      {
        title: 'Black leather wallet',
        description: 'Black leather wallet found near library reading room',
        categoryId: 'cat-wallet',
        locationId: 'loc-library',
        locationZone: 'Central Campus',
        occurredAt: new Date('2026-12-07T14:30:00Z'),
      }
    );

    expect(result.score).toBeGreaterThanOrEqual(DEFAULT_MATCH_THRESHOLD);
    expect(result.breakdown.categoryScore).toBe(0.2);
    expect(result.breakdown.locationScore).toBe(0.25);
    expect(result.breakdown.dateScore).toBe(0.15);
  });

  it('scores below threshold for unrelated items', () => {
    const result = computeItemMatchScore(
      {
        title: 'Silver MacBook Charger',
        description: '65W USB-C charger left in Lab 3',
        categoryId: 'cat-electronics',
        locationId: 'loc-lab',
        locationZone: 'North Wing',
        occurredAt: new Date('2026-12-01T10:00:00Z'),
      },
      {
        title: 'Blue steel water bottle',
        description: 'Insulated flask left on athletics bleachers',
        categoryId: 'cat-other',
        locationId: 'loc-sports',
        locationZone: 'South Wing',
        occurredAt: new Date('2026-12-20T10:00:00Z'),
      }
    );

    expect(result.score).toBeLessThan(DEFAULT_MATCH_THRESHOLD);
  });
});
