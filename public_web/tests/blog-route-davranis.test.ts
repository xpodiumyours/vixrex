import { afterEach, describe, expect, it, vi } from 'vitest';

const notFoundError = new Error('NEXT_NOT_FOUND');
const notFound = vi.fn(() => { throw notFoundError; });

vi.mock('next/navigation', () => ({ notFound }));
vi.mock('next/link', () => ({ default: (props: Record<string, unknown>) => props }));
vi.mock('next/image', () => ({ default: (props: Record<string, unknown>) => props }));

const { default: BlogListePage, metadata: blogListeMetadata } = await import('@/app/(site)/blog/page');
const { default: BlogYaziPage, generateMetadata: generateBlogPostMetadata, generateStaticParams } = await import('@/app/(site)/blog/[slug]/page');
const { yayindakiYazilar, yaziyiBul } = await import('@/data/blogYazilari');

type JsonLdScript = {
  type: string;
  props: { type?: string; dangerouslySetInnerHTML: { __html: string } };
};

type Eleman = {
  type?: unknown;
  props?: { children?: unknown; type?: string; dangerouslySetInnerHTML?: { __html: string } };
};

function cocuklariAl(sonuc: Eleman): Eleman[] {
  const cocuklar = sonuc.props?.children;
  if (Array.isArray(cocuklar)) return cocuklar as Eleman[];
  if (cocuklar && typeof cocuklar === 'object') return [cocuklar as Eleman];
  return [];
}

function jsonLdSemalari(sonuc: Eleman): Record<string, unknown>[] {
  return cocuklariAl(sonuc)
    .filter((c): c is Eleman & JsonLdScript => c?.type === 'script' && c.props?.type === 'application/ld+json')
    .map((s) => JSON.parse(String(s.props.dangerouslySetInnerHTML.__html)) as Record<string, unknown>);
}

describe('/blog ve /blog/[slug] davranisi', () => {
  afterEach(() => {
    notFound.mockClear();
  });

  it('blog listesi yayinlanan yazilar varken 404 atmaz ve JSON-LD uretir', () => {
    expect(yayindakiYazilar().length).toBeGreaterThan(0);
    const sonuc = BlogListePage() as Eleman;
    expect(notFound).not.toHaveBeenCalled();
    const semalar = jsonLdSemalari(sonuc);
    expect(semalar.some((s) => s['@type'] === 'Blog')).toBe(true);
    expect(semalar.some((s) => s['@type'] === 'BreadcrumbList')).toBe(true);
  });

  it('blog listesi metadata kurumsal canonical ve aciklama tasir', () => {
    const meta = blogListeMetadata as { alternates?: { canonical?: string }; description?: string };
    expect(meta.alternates?.canonical).toBe('/blog');
    const aciklama = String(meta.description || '').toLocaleLowerCase('tr-tr');
    expect(aciklama).toContain('kontrol edilmi' + String.fromCharCode(351));
  });

  it('bilinen slug icin sayfa 404 atmaz ve BlogPosting/BreadcrumbList/FAQPage semalari uretir', async () => {
    const slug = 'esnaf-dijital-vitrin-rehberi';
    expect(yaziyiBul(slug)).toBeTruthy();
    const sonuc = await BlogYaziPage({ params: Promise.resolve({ slug }) }) as Eleman;
    expect(notFound).not.toHaveBeenCalled();
    const semalar = jsonLdSemalari(sonuc);
    expect(semalar.some((s) => s['@type'] === 'BlogPosting')).toBe(true);
    expect(semalar.some((s) => s['@type'] === 'BreadcrumbList')).toBe(true);
    expect(semalar.some((s) => s['@type'] === 'FAQPage')).toBe(true);
  });

  it('bilinmeyen slug icin notFound cagirir (404 negatif)', async () => {
    await expect(BlogYaziPage({ params: Promise.resolve({ slug: 'olmayan-yazi-slug' }) })).rejects.toBe(notFoundError);
    expect(notFound).toHaveBeenCalled();
  });

  it('bilinmeyen slug metadata yazi bulunamadi dondurur', async () => {
    const meta = await generateBlogPostMetadata({ params: Promise.resolve({ slug: 'olmayan-yazi-slug' }) });
    expect(String(meta.title || '')).toContain('Yaz' + String.fromCharCode(305) + ' bulunamad' + String.fromCharCode(305));
  });

  it('generateStaticParams yayinlanan tum sluglari verir', () => {
    const params = generateStaticParams();
    const slugs = params.map((p: { slug: string }) => p.slug);
    expect(slugs).toContain('esnaf-dijital-vitrin-rehberi');
    expect(slugs).toContain('yerel-magaza-stogu-nasil-bulunur');
    expect(slugs).toContain('rafta-2-saat-ayirtma-nasil-calisir');
    expect(slugs).toContain('marka-urunlerinde-resmi-gorsel-guvencesi');
  });
});
