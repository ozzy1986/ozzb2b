import { describe, expect, it, vi } from 'vitest';
import type { Category, ProviderSummary } from './types';

vi.mock('./api', () => ({ listProviders: vi.fn() }));

import { listProviders } from './api';
import {
  groupByCategory,
  groupByCity,
  jsonLd,
  latestScrapedAt,
  listAllProviders,
  nicheCitySlugs,
} from './seo';

function provider(
  slug: string,
  city: string | null,
  extra: Partial<ProviderSummary> = {},
): ProviderSummary {
  return {
    slug,
    city: city ? { slug: city, name: city } : null,
    categories: [],
    last_scraped_at: null,
    ...extra,
  } as unknown as ProviderSummary;
}

function cat(id: number, slug: string, parent_id: number | null = null): Category {
  return { id, parent_id, slug, name: slug, description: null, position: id };
}

describe('city pages', () => {
  const list = [
    provider('a', 'moscow'),
    provider('b', 'moscow'),
    provider('c', 'moscow'),
    provider('d', 'kazan'),
    provider('e', 'kazan'),
    provider('f', 'perm'),
    provider('g', 'atlantis'),
    provider('h', null),
  ];

  it('groups only cities we can name in Russian', () => {
    const groups = groupByCity(list);
    expect([...groups.keys()].sort()).toEqual(['kazan', 'moscow', 'perm']);
  });

  it('skips thin cities and orders by size', () => {
    expect(nicheCitySlugs(list)).toEqual(['moscow', 'kazan']);
  });
});

describe('listAllProviders', () => {
  it('pages past the API limit of 100', async () => {
    const mocked = vi.mocked(listProviders);
    const page = (n: number, offset: number) =>
      Array.from({ length: n }, (_, i) => provider(`p${offset + i}`, null));
    mocked.mockImplementation(async (p) => {
      const offset = p?.offset ?? 0;
      expect(p?.limit).toBe(100);
      const items = offset === 0 ? page(100, 0) : page(30, offset);
      return { items, total: 130, limit: 100, offset, facets: null };
    });
    const all = await listAllProviders({ categories: ['x'] });
    expect(all).toHaveLength(130);
    expect(mocked).toHaveBeenCalledTimes(2);
  });
});

describe('jsonLd', () => {
  it('cannot be broken out of a script tag', () => {
    const out = jsonLd({ name: '</script><script>alert(1)</script>' }).__html;
    expect(out).not.toContain('</script>');
    expect(JSON.parse(out).name).toBe('</script><script>alert(1)</script>');
  });
});

describe('latestScrapedAt', () => {
  it('returns the newest valid timestamp and ignores nulls/invalid values', () => {
    const list = [
      provider('a', null, { last_scraped_at: null }),
      provider('b', null, { last_scraped_at: 'not-a-date' }),
      provider('c', null, { last_scraped_at: '2026-11-01T10:00:00Z' }),
      provider('d', null, { last_scraped_at: '2026-12-15T12:30:00Z' }),
    ];
    expect(latestScrapedAt(list)).toEqual(new Date('2026-12-15T12:30:00Z'));
  });

  it('returns undefined when no provider has a valid timestamp', () => {
    expect(latestScrapedAt([provider('a', null)])).toBeUndefined();
    expect(latestScrapedAt([])).toBeUndefined();
  });
});

describe('groupByCategory', () => {
  it('omits empty categories and propagates child matches to parent categories', () => {
    const root = cat(1, 'legal');
    const child = cat(2, 'corporate-law', 1);
    const empty = cat(3, 'contracts', 1);
    const list = [provider('a', 'moscow', { categories: [child] })];

    const grouped = groupByCategory(list, [root, child, empty]);
    expect([...grouped.keys()].sort()).toEqual(['corporate-law', 'legal']);
    expect(grouped.get('legal')).toHaveLength(1);
    expect(grouped.has('contracts')).toBe(false);
  });
});
