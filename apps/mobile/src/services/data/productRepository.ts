import { appConfig } from '../../config/appConfig';
import {
  ALSO_LIKE_TAG,
  buildCatalogFilterOptions,
  demoMarketplaceOverview,
  demoProducts,
  pickDropZoneProducts,
} from '@nidavellir/shared';
import type { CatalogFilterOptions, Product } from '@nidavellir/shared';
import { apiClient } from '../api/apiClient';
import { normalizeProduct } from '../../lib/productMedia';

/**
 * ProductRepository abstracts the data source.
 *
 * - In `mock` mode it returns bundled demo data instantly (no network).
 * - In `api` mode it calls the live backend, then falls back to mock if the
 *   request fails (emulator, offline, API down).
 */
export interface ProductListResult {
  items: Product[];
  page: number;
  limit: number;
  total: number;
  pages: number;
}

/** Live bundle card from GET /products/bundles */
export type CatalogBundle = {
  tag: string;
  name: string;
  subtitle: string;
  bannerImage: string;
  mainProductSlug: string;
  mainProduct: Product;
  products: Product[];
};

export interface ProductListQuery {
  category?: string;
  franchise?: string;
  search?: string;
  /** Exact tag match (e.g. anime). */
  tag?: string;
  collection?: 'bestsellers' | 'deals' | 'also-like' | 'restocking' | 'drop-zone' | 'for-you';
  bundleTag?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  inStockOnly?: boolean;
  sort?: 'price_asc' | 'price_desc' | 'rating' | 'newest';
  page?: number;
  limit?: number;
}

export type VisualSearchResult = {
  query: string;
  franchise?: string;
  category?: string;
  products: Product[];
  reason?: 'vision_unavailable';
};

/** Rank demo/catalog products from recent + wishlist signals (mock / offline For you). */
export function rankForYouFromSignals(
  catalog: Product[],
  signalProducts: Product[],
  limit = 12,
): Product[] {
  const inStock = catalog.filter((p) => p.stock > 0);
  if (!signalProducts.length) {
    return [...inStock].sort((a, b) => b.reviewCount - a.reviewCount).slice(0, limit);
  }
  const franchises = new Set(signalProducts.map((p) => p.franchise).filter(Boolean));
  const categories = new Set(signalProducts.map((p) => p.category).filter(Boolean));
  const tags = new Set(signalProducts.flatMap((p) => p.tags ?? []).filter(Boolean));
  const seedIds = new Set(signalProducts.map((p) => p.id));

  const scored = inStock
    .map((product) => {
      let score = 0;
      if (franchises.has(product.franchise)) score += 8;
      if (categories.has(product.category)) score += 4;
      for (const tag of product.tags ?? []) {
        if (tags.has(tag)) {
          score += 2;
          break;
        }
      }
      if (seedIds.has(product.id)) score -= 20;
      return { product, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || b.product.reviewCount - a.product.reviewCount)
    .map((row) => row.product);

  if (scored.length >= limit) return scored.slice(0, limit);
  const pad = [...inStock].sort((a, b) => b.reviewCount - a.reviewCount);
  const seen = new Set(scored.map((p) => p.id));
  for (const product of pad) {
    if (seen.has(product.id)) continue;
    scored.push(product);
    seen.add(product.id);
    if (scored.length >= limit) break;
  }
  return scored.slice(0, limit);
}

/** In-memory shelf cache so Home can paint instantly on revisit. */
const SHELF_TTL_MS = 3 * 60 * 1000;

type ShelfCacheEntry<T> = { value: T; at: number };

const shelfCache = new Map<string, ShelfCacheEntry<unknown>>();
const shelfInflight = new Map<string, Promise<unknown>>();

function peekShelfCache<T>(key: string): T | undefined {
  const hit = shelfCache.get(key) as ShelfCacheEntry<T> | undefined;
  if (!hit) return undefined;
  if (Date.now() - hit.at > SHELF_TTL_MS) {
    shelfCache.delete(key);
    return undefined;
  }
  return hit.value;
}

function writeShelfCache<T>(key: string, value: T) {
  shelfCache.set(key, { value, at: Date.now() });
}

async function loadShelfCached<T>(
  key: string,
  loader: () => Promise<T>,
  options?: { refresh?: boolean },
): Promise<T> {
  if (!options?.refresh) {
    const hit = peekShelfCache<T>(key);
    if (hit !== undefined) {
      return hit;
    }
  }
  const existing = shelfInflight.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }
  const promise = loader()
    .then((value) => {
      writeShelfCache(key, value);
      shelfInflight.delete(key);
      return value;
    })
    .catch((error) => {
      shelfInflight.delete(key);
      throw error;
    });
  shelfInflight.set(key, promise);
  return promise;
}

export interface CartQuote {
  items: Array<{ productId: string; quantity: number }>;
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
  itemCount: number;
}

export interface CreateOrderInput {
  customer: { name: string; email: string; phone: string };
  items: Array<{ productId: string; variantId?: string; quantity: number }>;
  shippingAddress: {
    fullName: string;
    phone: string;
    line1: string;
    city: string;
    state: string;
    postalCode: string;
  };
  paymentMethod: string;
}

export interface SearchSuggestions {
  queries: string[];
  categories: string[];
  franchises: string[];
  brands: string[];
}

function listFromMock(query: ProductListQuery = {}): ProductListResult {
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;

  const minPrice =
    query.minPrice !== undefined && Number.isFinite(query.minPrice) ? query.minPrice : undefined;
  const maxPrice =
    query.maxPrice !== undefined && Number.isFinite(query.maxPrice) ? query.maxPrice : undefined;
  const minRating =
    query.minRating !== undefined &&
    Number.isFinite(query.minRating) &&
    query.minRating >= 0 &&
    query.minRating <= 5
      ? query.minRating
      : undefined;

  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    return { items: [], page, limit, total: 0, pages: 0 };
  }

  let items = demoProducts.map(normalizeProduct);
  if (query.category) {
    items = items.filter((p) => p.category === query.category);
  }
  if (query.franchise) {
    const needle = query.franchise.toLowerCase();
    items = items.filter(
      (p) => p.franchise.toLowerCase() === needle || p.brand.toLowerCase() === needle,
    );
  }
  if (query.tag?.trim()) {
    const needle = query.tag.trim().toLowerCase();
    items = items.filter((p) => p.tags.some((tag) => tag.toLowerCase() === needle));
  }
  if (query.bundleTag) {
    const tag = query.bundleTag;
    items = items.filter(
      (p) => p.bundleTag === tag || p.tags.includes(tag),
    );
  }
  if (query.search) {
    const q = query.search.toLowerCase();
    items = items.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.franchise.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.tags.some((tag) => tag.toLowerCase().includes(q)),
    );
  }
  if (minPrice !== undefined) {
    items = items.filter((p) => p.price >= minPrice);
  }
  if (maxPrice !== undefined) {
    items = items.filter((p) => p.price <= maxPrice);
  }
  if (minRating !== undefined) {
    items = items.filter((p) => p.rating >= minRating);
  }
  if (query.collection === 'bestsellers') {
    items.sort((a, b) => b.reviewCount - a.reviewCount);
  }
  if (query.collection === 'deals') {
    items.sort((a, b) => b.compareAtPrice - b.price - (a.compareAtPrice - a.price));
  }
  if (query.collection === 'also-like') {
    // Future API: products tagged for recommendations (e.g. "you-may-also-like").
    const tagged = items.filter((p) =>
      p.tags.some((tag) => tag.toLowerCase() === ALSO_LIKE_TAG),
    );
    items = tagged.length ? tagged : items.sort((a, b) => b.rating - a.rating);
  }
  if (query.collection === 'drop-zone') {
    items = pickDropZoneProducts(items);
  }
  if (query.collection === 'restocking') {
    items = items.filter((p) => p.stock === 0);
  } else if (query.inStockOnly) {
    items = items.filter((p) => p.stock > 0);
  }
  if (query.sort === 'price_asc') items.sort((a, b) => a.price - b.price);
  if (query.sort === 'price_desc') items.sort((a, b) => b.price - a.price);
  if (query.sort === 'rating') items.sort((a, b) => b.rating - a.rating);

  const total = items.length;
  const start = (page - 1) * limit;
  return {
    items: items.slice(start, start + limit),
    page,
    limit,
    total,
    pages: Math.ceil(total / limit) || 1,
  };
}

function mapApiProduct(raw: Record<string, unknown>): Product {
  // Prefer Mongo `_id` so cart/orders resolve; never let a bare slug overwrite id.
  const mongoId = raw._id != null ? String(raw._id) : '';
  const fallbackId = raw.id != null ? String(raw.id) : '';
  const id = mongoId || fallbackId;
  const franchise = String(raw.franchise ?? '');
  const slug = raw.slug ? String(raw.slug) : undefined;
  const mapped: Product = {
    ...(raw as Product),
    id,
    brand: String(raw.brand ?? franchise),
    franchise,
    sku: raw.sku ? String(raw.sku) : (undefined as unknown as string),
    runeXp: raw.runeXp !== undefined ? Number(raw.runeXp) : (undefined as unknown as number),
    bundleTag: raw.bundleTag ? String(raw.bundleTag) : undefined,
    isBundleMain: Boolean(raw.isBundleMain),
    variants: Array.isArray(raw.variants)
      ? (raw.variants as Product['variants'])
      : undefined,
    stock: Number(raw.stock ?? 0),
  };
  if (slug) {
    (mapped as Product & { slug?: string }).slug = slug;
  }
  if (raw.compareAtPrice !== undefined) {
    mapped.compareAtPrice = Number(raw.compareAtPrice);
  }
  return normalizeProduct(mapped);
}

/** Match catalog prod-* ids to API products (Mongo id + slug). */
export function productMatchesCatalogId(product: Product, catalogId: string): boolean {
  if (product.id === catalogId) return true;
  const slug = catalogId.startsWith('prod-') ? catalogId.slice(5) : catalogId;
  const productSlug = (product as Product & { slug?: string }).slug;
  if (productSlug && productSlug === slug) return true;
  if (product.id === slug) return true;
  return false;
}

function mapProducts(items: unknown[] = []): Product[] {
  return items.map((item) => mapApiProduct(item as Record<string, unknown>));
}

function categoriesFromMock(): string[] {
  return [...new Set(demoProducts.map((p) => p.category))];
}

function franchisesFromMock(): string[] {
  return [...new Set(demoProducts.map((p) => p.franchise).filter(Boolean))].sort();
}

function filtersFromMock(): CatalogFilterOptions {
  const prices = demoProducts.map((p) => p.price);
  const ratings = demoProducts.map((p) => p.rating);
  return buildCatalogFilterOptions({
    categories: categoriesFromMock(),
    franchises: franchisesFromMock(),
    priceMin: prices.length ? Math.min(...prices) : 0,
    priceMax: prices.length ? Math.max(...prices) : 0,
    ratingMax: ratings.length ? Math.max(...ratings) : 5,
  });
}

function suggestionsFromMock(): SearchSuggestions {
  const queries = [
    ...new Set([
      ...demoProducts.flatMap((p) => p.tags),
      ...demoProducts.map((p) => p.name.split(' ')[0] ?? ''),
    ]),
  ]
    .filter(Boolean)
    .slice(0, 8);

  return {
    queries,
    categories: categoriesFromMock(),
    franchises: [...new Set(demoProducts.map((p) => p.franchise))],
    brands: [...new Set(demoProducts.map((p) => p.brand))].sort(),
  };
}

export class ProductRepository {
  private readonly useApi = appConfig.dataSource === 'api';

  /**
   * @param critical - orders/payments: never soft-fallback in api mode
   *   (avoids fake paid orders when the API is down).
   */
  private async withFallback<T>(
    apiCall: () => Promise<T>,
    fallback: () => T,
    options?: { critical?: boolean },
  ): Promise<T> {
    if (!this.useApi) {
      return fallback();
    }
    try {
      return await apiCall();
    } catch (error) {
      const allowSoft =
        !options?.critical && (appConfig.allowMockFallback as boolean) === true;
      if (!allowSoft) {
        throw error;
      }
      if (__DEV__) {
        // eslint-disable-next-line no-console
        console.warn('[ProductRepository] API failed; using mock fallback', error);
      }
      return fallback();
    }
  }

  async list(query: ProductListQuery = {}): Promise<ProductListResult> {
    return this.withFallback(async () => {
      const { data } = await apiClient.get('/products', { params: query });
      console.log('[PLP] /products raw API response', { query, data });
      const payload = data.data as {
        items: unknown[];
        pagination?: { page: number; limit: number; total: number; pages: number };
        page?: number;
        limit?: number;
        total?: number;
        pages?: number;
      };
      const pagination = payload.pagination ?? payload;
      return {
        items: mapProducts(payload.items),
        page: pagination.page ?? 1,
        limit: pagination.limit ?? 20,
        total: pagination.total ?? payload.items.length,
        pages: pagination.pages ?? 1,
      };
    }, () => listFromMock(query));
  }

  async getBySlug(slug: string): Promise<Product | undefined> {
    return this.withFallback(async () => {
      const { data } = await apiClient.get(`/products/${slug}`);
      return data.data.product ? mapApiProduct(data.data.product) : undefined;
    }, () => {
      const found =
        demoProducts.find((p) => p.id === slug) ??
        demoProducts.find((p) => (p as Product & { slug?: string }).slug === slug);
      return found ? normalizeProduct(found) : undefined;
    });
  }

  async getFeatured(): Promise<Product[]> {
    return this.withFallback(async () => {
      const { data } = await apiClient.get('/products/featured');
      return mapProducts(data.data.products);
    }, () =>
      mapProducts(demoMarketplaceOverview.products.filter((p) => p.isLimitedDrop || p.rating >= 4.8)),
    );
  }

  async getLimitedDrops(): Promise<Product[]> {
    return this.withFallback(async () => {
      const { data } = await apiClient.get('/products/limited-drops');
      return mapProducts(data.data.products);
    }, () => mapProducts(demoProducts.filter((p) => p.isLimitedDrop)));
  }

  async getDeals(options?: { refresh?: boolean }): Promise<Product[]> {
    return loadShelfCached(
      'deals',
      () =>
        this.withFallback(
          async () => {
            const { data } = await apiClient.get('/products', {
              params: { collection: 'deals', limit: 6 },
            });
            const payload = data.data as { items?: unknown[]; products?: unknown[] };
            return mapProducts(payload.items ?? payload.products ?? []);
          },
          () =>
            mapProducts(
              [...demoProducts]
                .sort((a, b) => b.compareAtPrice - b.price - (a.compareAtPrice - a.price))
                .slice(0, 6),
            ),
        ),
      options,
    );
  }

  peekDeals(): Product[] | undefined {
    return peekShelfCache<Product[]>('deals');
  }

  async getBestSellers(options?: { refresh?: boolean }): Promise<Product[]> {
    return loadShelfCached(
      'bestsellers',
      () =>
        this.withFallback(
          async () => {
            const { data } = await apiClient.get('/products', {
              params: { collection: 'bestsellers', limit: 6 },
            });
            const payload = data.data as { items?: unknown[]; products?: unknown[] };
            return mapProducts(payload.items ?? payload.products ?? []);
          },
          () => mapProducts([...demoProducts].sort((a, b) => b.reviewCount - a.reviewCount).slice(0, 6)),
        ),
      options,
    );
  }

  peekBestSellers(): Product[] | undefined {
    return peekShelfCache<Product[]>('bestsellers');
  }

  async getAlsoLike(limit = 6, options?: { refresh?: boolean }): Promise<Product[]> {
    return loadShelfCached(
      `also-like:${limit}`,
      () =>
        this.withFallback(
          async () => {
            const { data } = await apiClient.get('/products', {
              params: { collection: 'also-like', limit },
            });
            return mapProducts((data.data as ProductListResult).items);
          },
          () => listFromMock({ collection: 'also-like', limit }).items,
        ),
      options,
    );
  }

  peekAlsoLike(limit = 6): Product[] | undefined {
    return peekShelfCache<Product[]>(`also-like:${limit}`);
  }

  async getForYou(options?: {
    recentIds?: string[];
    signalProducts?: Product[];
    limit?: number;
    refresh?: boolean;
  }): Promise<Product[]> {
    const limit = options?.limit ?? 12;
    const recentIds = (options?.recentIds ?? []).filter(Boolean).slice(0, 12);
    const cacheKey = `for-you:${recentIds.join(',')}:${limit}`;
    return loadShelfCached(
      cacheKey,
      () =>
        this.withFallback(
          async () => {
            const { data } = await apiClient.get('/products/for-you', {
              params: {
                recentIds: recentIds.join(','),
                limit,
              },
            });
            return mapProducts((data.data?.products ?? []) as unknown[]);
          },
          () =>
            rankForYouFromSignals(
              demoProducts.map(normalizeProduct),
              options?.signalProducts ?? [],
              limit,
            ),
        ),
      { refresh: options?.refresh },
    );
  }

  peekForYou(recentIds: string[] = [], limit = 12): Product[] | undefined {
    const key = `for-you:${recentIds.filter(Boolean).slice(0, 12).join(',')}:${limit}`;
    return peekShelfCache<Product[]>(key);
  }

  /**
   * Photo → catalog search. Requires live API + vision key on the server.
   * Mock mode should not call this (UI shows a toast instead).
   */
  async visualSearch(imageUri: string): Promise<VisualSearchResult> {
    if (!this.useApi) {
      return { query: '', products: [], reason: 'vision_unavailable' };
    }
    const form = new FormData();
    const name = imageUri.split('/').pop() || 'search.jpg';
    const lower = name.toLowerCase();
    const type = lower.endsWith('.png')
      ? 'image/png'
      : lower.endsWith('.webp')
        ? 'image/webp'
        : 'image/jpeg';
    form.append('image', {
      uri: imageUri,
      name,
      type,
    } as unknown as Blob);

    const { data } = await apiClient.post('/products/visual-search', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60_000,
    });
    const payload = data.data as {
      query?: string;
      franchise?: string;
      category?: string;
      products?: unknown[];
      reason?: 'vision_unavailable';
    };
    return {
      query: String(payload.query ?? ''),
      franchise: payload.franchise,
      category: payload.category,
      products: mapProducts(payload.products ?? []),
      reason: payload.reason,
    };
  }

  async getByBundleTag(bundleTag: string): Promise<Product[]> {
    return this.withFallback(
      async () => {
        const { data } = await apiClient.get('/products', {
          params: { bundleTag, limit: 20 },
        });
        const payload = data.data as { items?: unknown[] };
        return mapProducts(payload.items ?? []);
      },
      () => listFromMock({ bundleTag, limit: 20 }).items,
    );
  }

  async getBundles(options?: { refresh?: boolean }): Promise<CatalogBundle[]> {
    return loadShelfCached(
      'bundles',
      () =>
        this.withFallback(
          async () => {
            const { data } = await apiClient.get('/products/bundles');
            const bundles = (data.data?.bundles ?? []) as Array<{
              tag: string;
              name: string;
              subtitle: string;
              bannerImage: string;
              mainProductSlug: string;
              mainProduct: unknown;
              products: unknown[];
            }>;
            return bundles.map((bundle) => ({
              tag: bundle.tag,
              name: bundle.name,
              subtitle: bundle.subtitle,
              bannerImage: bundle.bannerImage,
              mainProductSlug: bundle.mainProductSlug,
              mainProduct: mapApiProduct(bundle.mainProduct as Record<string, unknown>),
              products: mapProducts(bundle.products ?? []),
            }));
          },
          () => {
            const byTag = new Map<string, Product[]>();
            for (const product of demoProducts) {
              if (!product.bundleTag) continue;
              const list = byTag.get(product.bundleTag) ?? [];
              list.push(normalizeProduct(product));
              byTag.set(product.bundleTag, list);
            }
            return [...byTag.entries()].map(([tag, products]) => {
              const main = products.find((p) => p.isBundleMain) ?? products[0]!;
              return {
                tag,
                name: `${main.franchise} Bundle`,
                subtitle: `${products.length}-piece set`,
                bannerImage: main.imageUrl,
                mainProductSlug: main.id.replace(/^prod-/, ''),
                mainProduct: main,
                products,
              };
            });
          },
        ),
      options,
    );
  }

  peekBundles(): CatalogBundle[] | undefined {
    return peekShelfCache<CatalogBundle[]>('bundles');
  }

  async getById(productId: string): Promise<Product | undefined> {
    const slug = productId.startsWith('prod-') ? productId.slice(5) : productId;
    return this.getBySlug(slug);
  }

  async getRelated(product: Product): Promise<{ similar: Product[]; alsoLike: Product[] }> {
    const slug = (product as Product & { slug?: string }).slug ?? product.id;
    return this.withFallback(async () => {
      const { data } = await apiClient.get(`/products/${slug}/related`);
      return {
        similar: mapProducts(data.data.similar ?? []),
        alsoLike: mapProducts(data.data.alsoLike ?? []),
      };
    }, () => {
      const similar = mapProducts(
        demoProducts.filter((item) => item.id !== product.id && item.category === product.category).slice(0, 8) as unknown[],
      );
      const alsoLike = mapProducts(
        demoProducts.filter((item) => item.id !== product.id && item.franchise !== product.franchise).slice(0, 8) as unknown[],
      );
      return { similar, alsoLike };
    });
  }

  async getCategories(): Promise<string[]> {
    return this.withFallback(async () => {
      const { data } = await apiClient.get('/products/categories');
      return data.data.categories;
    }, categoriesFromMock);
  }

  async getFranchises(): Promise<string[]> {
    return this.withFallback(async () => {
      const { data } = await apiClient.get('/products/franchises');
      const list = (data.data.franchises as string[]) ?? [];
      return [...list].sort((a, b) => a.localeCompare(b));
    }, franchisesFromMock);
  }

  /**
   * Prefer GET /products/filters. If that route is missing (older deploy),
   * assemble the same shape from categories / franchises / price sorts so the
   * PLP slider still works before the API is redeployed.
   */
  async getFilterOptions(): Promise<CatalogFilterOptions> {
    if (!this.useApi) {
      return filtersFromMock();
    }
    try {
      const { data } = await apiClient.get('/products/filters');
      const filters = data.data.filters as CatalogFilterOptions;
      if (filters && Number(filters.priceMax) > Number(filters.priceMin)) {
        return filters;
      }
    } catch {
      // Older API without /filters — fall through and assemble.
    }

    try {
      const [categories, franchises, lowRes, highRes] = await Promise.all([
        this.getCategories(),
        this.getFranchises(),
        apiClient.get('/products', { params: { limit: 1, sort: 'price_asc', page: 1 } }),
        apiClient.get('/products', { params: { limit: 1, sort: 'price_desc', page: 1 } }),
      ]);
      const cheapest = mapProducts(lowRes.data?.data?.items ?? [])[0];
      const priciest = mapProducts(highRes.data?.data?.items ?? [])[0];
      const priceMin = cheapest?.price ?? 0;
      const priceMax = priciest?.price ?? priceMin;
      const ratingMax = Math.max(cheapest?.rating ?? 0, priciest?.rating ?? 0, 5);
      return buildCatalogFilterOptions({
        categories,
        franchises,
        priceMin,
        priceMax,
        ratingMax,
      });
    } catch (error) {
      if ((appConfig.allowMockFallback as boolean) === true) {
        return filtersFromMock();
      }
      throw error;
    }
  }

  async getSearchSuggestions(): Promise<SearchSuggestions> {
    return this.withFallback(async () => {
      const { data } = await apiClient.get('/products/suggestions');
      return data.data;
    }, suggestionsFromMock);
  }

  async getCartQuote(items: CartQuote['items']): Promise<CartQuote> {
    return this.withFallback(async () => {
      const { data } = await apiClient.post('/cart/quote', { items });
      return data.data.quote;
    }, () => {
      let subtotal = 0;
      let itemCount = 0;
      for (const line of items) {
        const product = demoProducts.find((p) => p.id === line.productId);
        if (!product) continue;
        subtotal += product.price * line.quantity;
        itemCount += line.quantity;
      }
      const shipping = subtotal >= 1499 || subtotal === 0 ? 0 : 99;
      const tax = Math.round(subtotal * 0.05);
      return { items, subtotal, shipping, tax, total: subtotal + shipping + tax, itemCount };
    });
  }

  async createOrder(
    input: CreateOrderInput,
    options?: { idempotencyKey?: string },
  ): Promise<{
    id: string;
    _id?: string;
    orderNumber?: string;
    status?: string;
    subtotal?: number;
    shipping?: number;
    tax?: number;
    total?: number;
    currency?: string;
    estimatedDelivery?: string;
    items?: Array<Record<string, unknown>>;
    shippingAddress?: Record<string, unknown>;
    customer?: Record<string, unknown>;
    createdAt?: string;
    awardedXp?: number;
    replayed?: boolean;
  }> {
    return this.withFallback(
      async () => {
        const headers: Record<string, string> = {};
        if (options?.idempotencyKey) {
          headers['Idempotency-Key'] = options.idempotencyKey;
        }
        const { data } = await apiClient.post(
          '/orders',
          options?.idempotencyKey
            ? { ...input, idempotencyKey: options.idempotencyKey }
            : input,
          { headers },
        );
        const order = data.data.order as Record<string, unknown>;
        const awardedXp =
          data.data.awardedXp !== undefined ? Number(data.data.awardedXp) : undefined;
        return {
          ...(order as object),
          id: String(order.id ?? order._id),
          _id: order._id ? String(order._id) : undefined,
          orderNumber: order.orderNumber ? String(order.orderNumber) : undefined,
          status: order.status ? String(order.status) : undefined,
          subtotal: order.subtotal !== undefined ? Number(order.subtotal) : undefined,
          shipping: order.shipping !== undefined ? Number(order.shipping) : undefined,
          tax: order.tax !== undefined ? Number(order.tax) : undefined,
          total: order.total !== undefined ? Number(order.total) : undefined,
          currency: order.currency ? String(order.currency) : undefined,
          estimatedDelivery: order.estimatedDelivery
            ? String(order.estimatedDelivery)
            : undefined,
          items: order.items as Array<Record<string, unknown>> | undefined,
          shippingAddress: order.shippingAddress as Record<string, unknown> | undefined,
          customer: order.customer as Record<string, unknown> | undefined,
          createdAt: order.createdAt ? String(order.createdAt) : undefined,
          awardedXp,
          replayed: Boolean(data.data.replayed),
        };
      },
      () => {
      let subtotal = 0;
      const lines = [];
      for (const line of input.items) {
        const product = demoProducts.find((p) => p.id === line.productId);
        if (!product) continue;
        const lineTotal = product.price * line.quantity;
        subtotal += lineTotal;
        lines.push({
          productId: product.id,
          name: product.name,
          price: product.price,
          quantity: line.quantity,
          imageUrl: product.imageUrl,
          lineTotal,
        });
      }
      const shipping = subtotal >= 1499 ? 0 : 99;
      const tax = Math.round(subtotal * 0.05);
      const isCod = input.paymentMethod === 'cash_on_delivery';
      return {
        id: `ORD-${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
        _id: undefined,
        orderNumber: `ORD-NDV-${Math.floor(1000 + Math.random() * 9000)}`,
        items: lines,
        subtotal,
        shipping,
        tax,
        total: subtotal + shipping + tax,
        currency: 'INR',
        status: isCod ? 'confirmed' : 'pending_payment',
        estimatedDelivery: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
        shippingAddress: input.shippingAddress,
        customer: input.customer,
        createdAt: new Date().toISOString(),
        awardedXp: isCod ? 100 : 0,
        replayed: false,
      };
    },
      { critical: true },
    );
  }

  async createPaymentIntent(orderId: string) {
    return this.withFallback(
      async () => {
        const { data } = await apiClient.post('/payments/intents', { orderId });
        return data.data.intent as {
          orderId: string;
          orderNumber: string;
          providerIntentId: string;
          keyId: string;
          amountMinor: number;
          currency: string;
          demoMode: boolean;
        };
      },
      () => ({
        orderId,
        orderNumber: orderId,
        providerIntentId: `order_demo_${Math.random().toString(36).slice(2, 10)}`,
        keyId: 'rzp_test_demo_nidavellir',
        amountMinor: 0,
        currency: 'INR',
        demoMode: true,
      }),
      { critical: true },
    );
  }

  async completeRazorpayDemo(orderId: string) {
    return this.withFallback(
      async () => {
        const { data } = await apiClient.post('/payments/razorpay/demo-complete', { orderId });
        const order = data.data.order as Record<string, unknown>;
        return {
          ...order,
          id: String(order.id ?? order._id ?? orderId),
          status: order.status ? String(order.status) : 'paid',
          awardedXp:
            data.data.awardedXp !== undefined ? Number(data.data.awardedXp) : undefined,
        };
      },
      () => ({
        id: orderId,
        status: 'paid',
        awardedXp: 100,
      }),
      { critical: true },
    );
  }

  async confirmRazorpayPayment(input: {
    orderId: string;
    providerIntentId: string;
    providerPaymentId: string;
    signature: string;
  }): Promise<{ id: string; status?: string; awardedXp?: number; [key: string]: unknown }> {
    return this.withFallback(
      async () => {
        const { data } = await apiClient.post('/payments/razorpay/confirm', input);
        const order = data.data.order as Record<string, unknown>;
        return {
          ...order,
          id: String(order.id ?? order._id ?? input.orderId),
          status: order.status ? String(order.status) : undefined,
          awardedXp:
            data.data.awardedXp !== undefined ? Number(data.data.awardedXp) : undefined,
        };
      },
      () => ({
        id: input.orderId,
        status: 'paid',
        awardedXp: 100,
      }),
      { critical: true },
    );
  }
}

export const productRepository = new ProductRepository();
