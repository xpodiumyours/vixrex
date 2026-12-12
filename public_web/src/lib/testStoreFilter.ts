const TEST_STORE_PATTERN = /(test|deneme|aasd|sssss|dename|mwehba|afasf|sanane|sananr|-mw[a-z0-9]{6,}|banane|denersm|denerşm)/i;
const TEST_STORE_SLUGS = new Set(["moda-sofra-ve-ev-gerecleri-mxipfmvb"]);

export type TestStoreFilterInput = {
  name?: string | null;
  slug?: string | null;
  is_demo?: boolean | null;
};

export function isTestOrDenemeStore(store: TestStoreFilterInput): boolean {
  if (store.is_demo === true) return false;
  const name = (store.name ?? "").trim();
  const slug = (store.slug ?? "").trim();
  if (TEST_STORE_SLUGS.has(slug.toLowerCase())) return true;
  return TEST_STORE_PATTERN.test(name) || TEST_STORE_PATTERN.test(slug);
}
