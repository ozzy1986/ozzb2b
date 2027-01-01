import { describe, expect, it, vi } from 'vitest';
import type { Category, ProviderSummary } from '@/lib/types';

vi.mock('@/lib/api', () => ({
  getCategories: vi.fn(),
  listProviders: vi.fn(),
}));

import { getCategories, listProviders } from '@/lib/api';
import sitemap from './sitemap';

const CAT_ACCOUNTING: Category = {
  id: 1,
  parent_id: null,
  slug: 'accounting',
  name: 'Accounting',
  description: null,
  position: 1,
};
const CAT_MP: Category = {
  id: 2,
  parent_id: 1,
  slug: 'marketplace-accounting',
  name: 'Marketplace Accounting',
  description: null,
  position: 2,
};
const CAT_EMPTY: Category = {
  id: 3,
  parent_id: null,
  slug: 'contracts',
  name: 'Contracts',
  description: null,
  position: 3,
};

function makeProvider(
  slug: string,
  citySlug: string | null,
  categories: Category[],
  lastScrapedAt: string | null,
): ProviderSummary {
  return {
    id: slug,
    slug,
    display_name: slug,
    description: null,
    country: { id: 1, code: 'RU', name: 'Russia', slug: 'russia' },
    city: citySlug ? { id: 1, country_id: 1, slug: citySlug, name: citySlug, region: null } : null,
    legal_form: null,
    year_founded: null,
    employee_count_range: null,
    logo_url: null,
    categories,
    last_scraped_at: lastScrapedAt,
  };
}

describe('sitemap', () => {
  it('omits empty categories and uses real provider timestamps for lastModified', async () => {
    const p1 = makeProvider('alpha', 'moscow', [CAT_MP], '2026-12-20T05:00:00Z');
    const p2 = makeProvider('beta', 'moscow', [CAT_MP], '2026-12-28T09:30:00Z');

    vi.mocked(getCategories).mockResolvedValue([CAT_ACCOUNTING, CAT_MP, CAT_EMPTY]);
    vi.mocked(listProviders).mockResolvedValue({
      items: [p1, p2],
      total: 2,
      limit: 100,
      offset: 0,
      facets: null,
    });

    const entries = await sitemap();
    const byUrl = new Map(entries.map((e) => [e.url, e]));

    // Empty category is excluded; parent of populated child is included.
    expect(byUrl.has('https://ozzb2b.com/providers?category=contracts')).toBe(false);
    expect(byUrl.has('https://ozzb2b.com/providers?category=accounting')).toBe(true);
    expect(byUrl.has('https://ozzb2b.com/providers?category=marketplace-accounting')).toBe(true);

    // City page with 2 niche providers is included with the latest provider timestamp.
    expect(byUrl.get('https://ozzb2b.com/buhgalteriya-dlya-marketpleysov/moscow')?.lastModified).toEqual(
      new Date('2026-12-28T09:30:00Z'),
    );

    // Dynamic catalog pages reflect real scrape timestamps rather than build time.
    expect(byUrl.get('https://ozzb2b.com/')?.lastModified).toEqual(new Date('2026-12-28T09:30:00Z'));
    expect(byUrl.get('https://ozzb2b.com/providers')?.lastModified).toEqual(
      new Date('2026-12-28T09:30:00Z'),
    );
    expect(byUrl.get('https://ozzb2b.com/providers/alpha')?.lastModified).toEqual(
      new Date('2026-12-20T05:00:00Z'),
    );

    // Purely static pages omit lastModified instead of emitting a fake current timestamp.
    expect(byUrl.get('https://ozzb2b.com/categories')?.lastModified).toBeUndefined();
    expect(byUrl.get('https://ozzb2b.com/request')?.lastModified).toBeUndefined();
  });
});
