import type { MetadataRoute } from 'next';
import { getCategories } from '@/lib/api';
import {
  NICHE,
  SITE_URL,
  groupByCategory,
  groupByCity,
  latestScrapedAt,
  listAllProviders,
  nicheCitySlugs,
} from '@/lib/seo';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, providers, niche] = await Promise.all([
    getCategories().catch(() => []),
    listAllProviders({ countries: ['RU'] }).catch(() => []),
    listAllProviders({ categories: [NICHE.category] }).catch(() => []),
  ]);

  const catalogLastMod = latestScrapedAt(providers);
  const nicheLastMod = latestScrapedAt(niche);
  const nicheByCity = groupByCity(niche);
  const byCategory = groupByCategory(providers, categories);

  const base: MetadataRoute.Sitemap = [
    {
      url: `${SITE_URL}/`,
      ...(catalogLastMod ? { lastModified: catalogLastMod } : {}),
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${SITE_URL}${NICHE.path}`,
      ...(nicheLastMod ? { lastModified: nicheLastMod } : {}),
      changeFrequency: 'weekly',
      priority: 0.95,
    },
    {
      url: `${SITE_URL}/providers`,
      ...(catalogLastMod ? { lastModified: catalogLastMod } : {}),
      changeFrequency: 'daily',
      priority: 0.8,
    },
    { url: `${SITE_URL}/categories`, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITE_URL}/request`, changeFrequency: 'monthly', priority: 0.7 },
  ];

  const cityPages: MetadataRoute.Sitemap = nicheCitySlugs(niche).map((slug) => {
    const lastModified = latestScrapedAt(nicheByCity.get(slug) ?? []);
    return {
      url: `${SITE_URL}${NICHE.path}/${slug}`,
      ...(lastModified ? { lastModified } : {}),
      changeFrequency: 'weekly',
      priority: 0.85,
    };
  });

  // Only include categories that have at least one published RU provider:
  // empty filter pages are thin / soft-404 content for search engines.
  const categoryPages: MetadataRoute.Sitemap = categories
    .filter((c) => (byCategory.get(c.slug)?.length ?? 0) > 0)
    .map((c) => {
      const lastModified = latestScrapedAt(byCategory.get(c.slug) ?? []);
      return {
        url: `${SITE_URL}/providers?category=${encodeURIComponent(c.slug)}`,
        ...(lastModified ? { lastModified } : {}),
        changeFrequency: 'weekly',
        priority: 0.5,
      };
    });

  const providerPages: MetadataRoute.Sitemap = providers.map((p) => {
    const lastModified = latestScrapedAt([p]);
    return {
      url: `${SITE_URL}/providers/${p.slug}`,
      ...(lastModified ? { lastModified } : {}),
      changeFrequency: 'weekly',
      priority: 0.6,
    };
  });

  return [...base, ...cityPages, ...categoryPages, ...providerPages];
}
