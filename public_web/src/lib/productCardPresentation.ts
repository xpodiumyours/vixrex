import { buildOfficialGoogleMapsSearchUrl } from "@/lib/googleMapsUrls";
import {
  productAttributesForSurface,
  productAttributesForTemplate,
  productTemplateByKey,
} from "./productAttributeSchema";
import {
  normalizeProductMetadata,
  normalizeProductVariants,
  type ProductAttributeValue,
  type ProductVariant,
} from "./productRichData";
import { kategoriBirlestir } from "./kategoriBirlesim";
import { kural32MetinTemizle } from "./kural32Metin";
import { normalizeGoogleGtin } from "./productStructuredData";
import { getDistrictsForProvince, turkeyProvinces } from "./turkeyCities";

export interface ProductQuickFact {
  key: string;
  label: string;
  value: string;
}

export interface ProductVariantOptionGroup {
  key: string;
  label: string;
  values: string[];
}

export function productPhotoCountBadge(imageCount: number): string | null {
  if (imageCount <= 1) return null;
  return `1/${imageCount}`;
}

export function hesaplaYerindeIzgaraListesi<T>(
  liste: readonly T[],
  acikIndeks: number | null,
  sutunSayisi: number,
): Array<{ urun: T; orijinalIndeks: number }> {
  const sutun = Math.max(1, Math.trunc(sutunSayisi) || 1);
  const duzListe = liste.map((urun, orijinalIndeks) => ({ urun, orijinalIndeks }));
  if (
    acikIndeks == null ||
    !Number.isInteger(acikIndeks) ||
    acikIndeks < 0 ||
    acikIndeks >= liste.length ||
    sutun < 2
  ) {
    return duzListe;
  }

  const satirBasi = Math.floor(acikIndeks / sutun) * sutun;
  if (acikIndeks % sutun !== sutun - 1) return duzListe;

  const hedef = Math.max(0, satirBasi + sutun - 2);
  const acikEleman = { urun: liste[acikIndeks], orijinalIndeks: acikIndeks };
  const sonuc: Array<{ urun: T; orijinalIndeks: number }> = [];
  for (let i = 0; i < liste.length; i += 1) {
    if (i === acikIndeks) continue;
    if (i === hedef) sonuc.push(acikEleman);
    sonuc.push({ urun: liste[i], orijinalIndeks: i });
  }
  if (hedef >= liste.length) sonuc.push(acikEleman);
  return sonuc;
}

function formatAttributeValue(value: ProductAttributeValue["value"], unit?: string) {
  const formatted = Array.isArray(value)
    ? value.join(", ")
    : typeof value === "boolean"
      ? value
        ? "Evet"
        : "Hayır"
      : String(value);
  return unit ? `${formatted} ${unit}` : formatted;
}

function tuketiciMetni(value: string): string {
  return value
    .replace(/\s*\((varsayılan|varsayilan)\)\s*$/iu, "")
    .replace(/(\d)\s*gr\b/giu, "$1 g")
    .replace(/(\d)\s*lt\b/giu, "$1 L")
    .trim();
}

function hamEtiketMi(etiket: string): boolean {
  return (
    !etiket ||
    etiket === "size" ||
    etiket === "color" ||
    etiket === "variant"
  );
}

function bedenVeyaOlcuEtiketi(key: string, label: string, degerler: string[]): string {
  const anahtar = String(key || "").trim().toLowerCase();
  const etiket = String(label || "").trim().toLowerCase();
  const hamEtiket = hamEtiketMi(etiket);
  const hacimVeyaOlcuMu = degerler.some((d) =>
    /\d\s*(ml|lt|l|cl|cc|gr|g|kg|kilo|cm|mm|m|adet|paket|koli)\b/iu.test(d),
  );
  if (anahtar === "size" || etiket === "size" || etiket === "beden") {
    if (hacimVeyaOlcuMu) return "Ölçü";
    return hamEtiket || etiket === "beden" ? "Beden" : label;
  }
  if (anahtar === "color" || etiket === "color") {
    return hamEtiket ? "Renk / Yüzey" : label;
  }
  if (anahtar === "variant" || etiket === "variant") {
    return hamEtiket ? "Seçenek" : label;
  }
  return String(label || "").trim() || String(key || "").trim();
}

const PRICE_MODE_LABELS = {
  fixed: "Sabit fiyat",
  starting_from: "Başlangıç fiyatı",
  ask: "Fiyat sor",
} as const;

const SERVICE_LOCATION_LABELS = {
  business: "İşletmede",
  customer: "Müşteri adresinde",
  remote: "Uzaktan",
} as const;

const CONDITION_LABELS: Record<string, string> = {
  new: "Yeni",
  used: "Kullanılmış",
  refurbished: "Yenilenmiş",
};

function serviceFacts(metadata: ReturnType<typeof normalizeProductMetadata>, detail = false) {
  const facts: ProductQuickFact[] = [];
  const service = metadata.service;
  if (!service) return facts;

  if (service.serviceType) {
    facts.push({ key: "serviceType", label: "Hizmet türü", value: service.serviceType });
  }
  if (service.priceMode) {
    facts.push({ key: "priceMode", label: "Fiyat biçimi", value: PRICE_MODE_LABELS[service.priceMode] });
  }
  if (service.durationMinutes != null) {
    facts.push({ key: "durationMinutes", label: "Tahmini süre", value: `${service.durationMinutes} dk` });
  }
  if (service.serviceLocation) {
    facts.push({
      key: "serviceLocation",
      label: "Hizmet yeri",
      value: SERVICE_LOCATION_LABELS[service.serviceLocation],
    });
  }
  if (detail && service.included?.length) {
    facts.push({
      key: "included",
      label: "Hizmete dahil olanlar",
      value: service.included.join(", "),
    });
  }
  return facts;
}

const KURAL32_HASSAS_ANAHTARLAR = new Set([
  "vergino",
  "vergi_no",
  "verginumarasi",
  "vkn",
  "tckn",
  "taxid",
  "tax_id",
  "tedarikcivergino",
  "suppliertaxid",
  "supplier_tax_id",
  "alisfiyati",
  "alis_fiyati",
  "alisbirimfiyat",
  "alisbirimfiyati",
  "alistutari",
  "faturaalisfiyati",
  "purchaseprice",
  "purchase_price",
  "purchasepriceamount",
  "purchase_price_amount",
  "toptanfiyat",
  "toptan_fiyat",
  "toptanalisfiyati",
  "wholesaleprice",
  "wholesale_price",
  "tedarikcifiyati",
  "iban",
  "iskonto",
  "discount",
  "ettn",
  "faturano",
  "fatura_no",
  "invoiceno",
  "invoice_no",
  "tckimlikno",
  "tc_kimlik_no",
  "tcno",
  "tc_no",
  "maliyet",
  "costprice",
  "cost_price",
]);

const KURAL32_HASSAS_ETIKET_DESENLERI = [
  "vkn",
  "tckn",
  "vergi no",
  "vergi numara",
  "alis fiyat",
  "toptan fiyat",
  "toptan alis",
  "fatura alis",
  "purchase price",
  "wholesale price",
  "tax id",
  "iban",
  "iskonto",
  "discount",
  "ettn",
  "fatura no",
  "maliyet",
];

function kural32NormalizeMetin(deger: string): string {
  return deger
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function diakritiksizMetin(deger: string): string {
  return kural32NormalizeMetin(deger);
}

export function diakritiksizParcaIceriyorMu(metin: string, parca: string): boolean {
  const temizParca = kural32NormalizeMetin(parca).trim();
  if (!temizParca) return false;
  const temizMetin = kural32NormalizeMetin(metin);
  const escaped = temizParca.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`).test(temizMetin);
}

export function kural32HassasAlanMi(
  key: string,
  label: string | undefined,
  hasDefinition: boolean,
): boolean {
  const temizAnahtar = kural32NormalizeMetin(key).replace(/[^a-z0-9_]/g, "");
  const altCizgisiz = temizAnahtar.replace(/_/g, "");
  if (
    KURAL32_HASSAS_ANAHTARLAR.has(temizAnahtar) ||
    KURAL32_HASSAS_ANAHTARLAR.has(altCizgisiz)
  ) {
    return true;
  }
  if (!hasDefinition && altCizgisiz === "unitprice") {
    return true;
  }
  const temizEtiket = kural32NormalizeMetin(String(label || ""));
  return KURAL32_HASSAS_ETIKET_DESENLERI.some((desen) => temizEtiket.includes(desen));
}

function metadataAttributeFacts(args: {
  metadata: ReturnType<typeof normalizeProductMetadata>;
  surface: "card" | "quick" | "detail";
  existingKeys: Set<string>;
}) {
  const definitions = productAttributesForSurface(args.metadata.templateKey, args.surface);
  const definitionByKey = new Map(definitions.map((definition) => [definition.key, definition]));
  const facts: ProductQuickFact[] = [];

  for (const attribute of args.metadata.attributes || []) {
    if (args.existingKeys.has(attribute.key)) continue;
    if (
      args.surface !== "detail" &&
      (attribute.key.endsWith("_reported") || String(attribute.label || "").includes("(aktarılan)"))
    ) {
      continue;
    }
    const definition = definitionByKey.get(attribute.key);
    if (kural32HassasAlanMi(attribute.key, attribute.label || definition?.label, Boolean(definition))) {
      continue;
    }
    if (!definition && !args.metadata.lunaInvoice) continue;
    const rawValue = formatAttributeValue(attribute.value, attribute.unit);
    const okunur = Array.isArray(attribute.value)
      ? attribute.value
          .map((item) => definition?.optionLabels?.[String(item)] ?? String(item))
          .join(", ")
      : definition?.optionLabels?.[rawValue] ?? CONDITION_LABELS[rawValue] ?? rawValue;
    const deger =
      attribute.key === "category"
        ? kategoriBirlestir(okunur).ad || okunur
        : tuketiciMetni(okunur);
    const temelEtiket = attribute.label || definition?.label || attribute.key;
    facts.push({
      key: attribute.key,
      label: bedenVeyaOlcuEtiketi(attribute.key, temelEtiket, [deger]),
      value: deger,
    });
  }
  return facts;
}

export function buildProductQuickFacts(args: {
  brand?: string | null;
  metadata?: unknown;
  limit?: number;
}): ProductQuickFact[] {
  const metadata = normalizeProductMetadata(args.metadata);
  const limit = Math.max(0, args.limit ?? 4);
  const facts: ProductQuickFact[] = [];

  const brand = String(args.brand || "").trim();
  if (brand && metadata.itemKind !== "service") {
    facts.push({ key: "brand", label: "Marka", value: brand });
  }

  if (metadata.itemKind === "service") {
    facts.push(...serviceFacts(metadata));
  }

  facts.push(
    ...metadataAttributeFacts({
      metadata,
      surface: "quick",
      existingKeys: new Set(facts.map((fact) => fact.key)),
    }),
  );

  return facts.slice(0, limit);
}

export function buildProductDetailFacts(args: {
  brand?: string | null;
  barcode?: string | null;
  metadata?: unknown;
}): ProductQuickFact[] {
  const metadata = normalizeProductMetadata(args.metadata);
  const facts: ProductQuickFact[] = [];

  if (metadata.itemKind === "service") {
    facts.push(...serviceFacts(metadata, true));
    facts.push(
      ...metadataAttributeFacts({
        metadata,
        surface: "detail",
        existingKeys: new Set(facts.map((fact) => fact.key)),
      }),
    );
    return facts;
  }

  const brand = String(args.brand || "").trim();
  const barcode = String(args.barcode || "").trim();
  if (brand) {
    facts.push({ key: "brand", label: "Marka", value: brand });
  }
  if (barcode) {
    facts.push({ key: "barcode", label: "Barkod / GTIN", value: barcode });
  }
  if (metadata.identifiers?.sku) {
    facts.push({ key: "sku", label: "Stok kodu / SKU", value: metadata.identifiers.sku });
  }
  if (metadata.identifiers?.mpn) {
    facts.push({ key: "mpn", label: "Üretici parça kodu / MPN", value: metadata.identifiers.mpn });
  }

  facts.push(
    ...metadataAttributeFacts({
      metadata,
      surface: "detail",
      existingKeys: new Set(facts.map((fact) => fact.key)),
    }),
  );

  return facts;
}

const TUKETICI_GIZLI_ANAHTARLAR = new Set(["barcode", "sku", "mpn"]);

export function buildConsumerDetailFacts(args: {
  brand?: string | null;
  barcode?: string | null;
  metadata?: unknown;
}): ProductQuickFact[] {
  const facts = buildProductDetailFacts(args).filter(
    (fact) => !TUKETICI_GIZLI_ANAHTARLAR.has(fact.key) && !fact.label.includes("(aktarılan)"),
  );
  const miktarDegerleri = new Set(
    facts
      .filter((fact) => fact.key === "netQuantity" || fact.key === "size")
      .map((fact) => fact.value),
  );
  return facts.filter(
    (fact) => !(fact.key === "variant" && miktarDegerleri.has(fact.value)),
  );
}

export function productVariantsForTemplate(
  value: unknown,
  templateKey?: string | null,
  lunaInvoice = false,
): ProductVariant[] {
  const variants = normalizeProductVariants(value, lunaInvoice);
  if (lunaInvoice) return variants;
  const template = productTemplateByKey(templateKey);
  if (!template) return [];

  const variantDefinitions = productAttributesForTemplate(templateKey).filter(
    (definition) => definition.variantEligible,
  );
  if (variantDefinitions.length === 0) return variants;

  const allowedKeys = new Set(variantDefinitions.map((definition) => definition.key));
  return variants
    .map((variant) => ({
      ...variant,
      options: Object.fromEntries(
        Object.entries(variant.options).filter(
          ([key, optionValue]) => allowedKeys.has(key) && optionValue.trim().length > 0,
        ),
      ),
    }))
    .filter((variant) => Object.keys(variant.options).length > 0);
}

export function buildVariantOptionFacts(value: unknown, templateKey?: string | null, lunaInvoice = false): ProductQuickFact[] {
  return buildVariantOptionGroups(value, templateKey, lunaInvoice).map((group) => ({
    key: `variant:${group.key}`,
    label: group.label,
    value: group.values.join(", "),
  }));
}

export function buildVariantOptionGroups(
  value: unknown,
  templateKey?: string | null,
  lunaInvoice = false,
): ProductVariantOptionGroup[] {
  const variants = productVariantsForTemplate(value, templateKey, lunaInvoice);
  const valuesByKey = new Map<string, Set<string>>();
  const definitions = productAttributesForTemplate(templateKey).filter(
    (definition) => definition.variantEligible,
  );
  const definitionByKey = new Map(definitions.map((definition) => [definition.key, definition]));

  for (const variant of variants) {
    for (const [key, optionValue] of Object.entries(variant.options)) {
      const values = valuesByKey.get(key) ?? new Set<string>();
      values.add(optionValue);
      valuesByKey.set(key, values);
    }
  }

  return Array.from(valuesByKey.entries()).map(([key, values]) => {
    const arr = Array.from(values);
    const temelEtiket = definitionByKey.get(key)?.label || key;
    return {
      key,
      label: bedenVeyaOlcuEtiketi(key, temelEtiket, arr),
      values: arr,
    };
  });
}

const KNOWN_SIZE_ORDER = new Map<string, number>([
  ["XXS", 0],
  ["XS", 1],
  ["S", 2],
  ["M", 3],
  ["L", 4],
  ["XL", 5],
  ["XXL", 6],
  ["2XL", 7],
  ["3XL", 8],
  ["4XL", 9],
  ["5XL", 10],
]);

export function variantIsInStock(variant: ProductVariant): boolean {
  if (typeof variant.stockQuantity === "number" && variant.stockQuantity <= 0) {
    return false;
  }
  const status = String(variant.stockStatus ?? "").toLocaleLowerCase("tr-TR");
  return !status.includes("tükendi");
}

export function findMatchingVariant(
  value: unknown,
  selectedOptions: Record<string, string>,
  templateKey?: string | null,
  lunaInvoice = false,
): ProductVariant | null {
  const variants = productVariantsForTemplate(value, templateKey, lunaInvoice);
  const selectedEntries = Object.entries(selectedOptions).filter(([, optionValue]) => optionValue);
  if (!selectedEntries.length) {
    return variants.length === 1 ? variants[0] : null;
  }
  return (
    variants.find(
      (variant) =>
        selectedEntries.every(([key, optionValue]) => variant.options[key] === optionValue) &&
        Object.keys(variant.options).every((key) => Boolean(selectedOptions[key]?.trim())),
    ) ?? null
  );
}

export function variantOptionIsAvailable(
  value: unknown,
  selectedOptions: Record<string, string>,
  optionKey: string,
  optionValue: string,
  templateKey?: string | null,
  lunaInvoice = false,
): boolean {
  const variants = productVariantsForTemplate(value, templateKey, lunaInvoice);
  return variants.some((variant) => {
    if (variant.options[optionKey] !== optionValue) return false;
    if (!variantIsInStock(variant)) return false;
    return Object.entries(selectedOptions).every(([key, selectedValue]) => {
      if (!selectedValue || key === optionKey) return true;
      return variant.options[key] === selectedValue;
    });
  });
}

export function variantOptionCanBeSelected(
  value: unknown,
  selectedOptions: Record<string, string>,
  optionKey: string,
  optionValue: string,
  groupIndex: number,
  templateKey?: string | null,
  lunaInvoice = false,
): boolean {
  if (groupIndex === 0) {
    return variantOptionIsAvailable(
      value,
      {},
      optionKey,
      optionValue,
      templateKey,
      lunaInvoice,
    );
  }
  return variantOptionIsAvailable(
    value,
    selectedOptions,
    optionKey,
    optionValue,
    templateKey,
    lunaInvoice,
  );
}

export function resolveVariantSelectionPrompt(
  variantGroups: ProductVariantOptionGroup[],
  selectedOptions: Record<string, string>,
): string {
  const missingGroups = variantGroups.filter((group) => !selectedOptions[group.key]);
  const hasMissingSize = missingGroups.some(
    (group) =>
      group.key === "size" ||
      group.key === "beden" ||
      group.label.toLocaleLowerCase("tr-TR").includes("beden"),
  );
  return hasMissingSize ? "Lütfen beden seçin" : "Lütfen seçenek belirleyin";
}

export function resolveInitialVariantOptions(
  variants: ProductVariant[],
  initialVariantId?: string | null,
): Record<string, string> {
  if (variants.length === 0) return {};
  const cleanId = String(initialVariantId ?? "").trim();
  if (cleanId) {
    const matched = variants.find((variant) => variant.id === cleanId);
    if (matched && variantIsInStock(matched)) {
      return { ...matched.options };
    }
  }
  if (variants.length === 1) {
    return { ...variants[0].options };
  }
  const keys = new Set<string>();
  for (const variant of variants) {
    for (const key of Object.keys(variant.options)) {
      keys.add(key);
    }
  }
  const autoSelected: Record<string, string> = {};
  for (const key of keys) {
    const values = new Set(variants.map((variant) => variant.options[key]).filter(Boolean));
    if (values.size === 1) {
      const onlyValue = Array.from(values)[0];
      if (onlyValue) autoSelected[key] = onlyValue;
    }
  }
  return autoSelected;
}

export function nextSelectedVariantOptions(
  variants: ProductVariant[],
  selectedOptions: Record<string, string>,
  key: string,
  value: string,
): Record<string, string> {
  const nextOptions: Record<string, string> = { ...selectedOptions, [key]: value };
  const stillValid = variants.some(
    (variant) =>
      variantIsInStock(variant) &&
      Object.entries(nextOptions).every(([k, v]) => !v || variant.options[k] === v),
  );
  if (stillValid) return nextOptions;

  const inStockWithKey = variants.filter(
    (variant) => variantIsInStock(variant) && variant.options[key] === value,
  );
  if (inStockWithKey.length === 0) return selectedOptions;
  if (inStockWithKey.length === 1) return { ...inStockWithKey[0].options };

  const fallback: Record<string, string> = { [key]: value };
  const otherKeys = new Set<string>();
  for (const variant of inStockWithKey) {
    for (const optionKey of Object.keys(variant.options)) {
      if (optionKey !== key) otherKeys.add(optionKey);
    }
  }
  for (const otherKey of otherKeys) {
    const values = new Set(
      inStockWithKey.map((variant) => variant.options[otherKey]).filter(Boolean),
    );
    if (values.size === 1) {
      const onlyValue = Array.from(values)[0];
      if (onlyValue) fallback[otherKey] = onlyValue;
    }
  }
  return fallback;
}

export function productVariantCount(
  value: unknown,
  templateKey?: string | null,
  lunaInvoice = false,
): number {
  return productVariantsForTemplate(value, templateKey, lunaInvoice).length;
}

export function productVariantLabel(
  value: unknown,
  templateKey?: string | null,
  lunaInvoice = false,
): string | null {
  const count = productVariantCount(value, templateKey, lunaInvoice);
  return count > 1 ? `${count} seçenek` : null;
}

function sizeSortKey(label: string, firstIndex: number): { group: number; rank: number; index: number } {
  const upper = label.trim().toUpperCase();
  const knownRank = KNOWN_SIZE_ORDER.get(upper);
  if (knownRank !== undefined) {
    return { group: 0, rank: knownRank, index: firstIndex };
  }
  const numericMatch = upper.match(/^(\d+(?:[.,]\d+)?)/);
  if (numericMatch) {
    const parsed = Number(numericMatch[1].replace(",", "."));
    if (Number.isFinite(parsed)) {
      return { group: 1, rank: parsed, index: firstIndex };
    }
  }
  return { group: 2, rank: firstIndex, index: firstIndex };
}

export function productCardSizePills(
  value: unknown,
  templateKey?: string | null,
  lunaInvoice = false,
): Array<{ label: string; available: boolean }> {
  const variants = productVariantsForTemplate(value, templateKey, lunaInvoice);
  const byLabel = new Map<string, { label: string; available: boolean; firstIndex: number }>();
  let indexCounter = 0;

  for (const variant of variants) {
    const rawSize = (variant.options.size ?? variant.options.beden ?? "").trim();
    if (!rawSize) continue;
    const inStock = variantIsInStock(variant);
    const existing = byLabel.get(rawSize);
    if (existing) {
      if (inStock) existing.available = true;
    } else {
      byLabel.set(rawSize, { label: rawSize, available: inStock, firstIndex: indexCounter });
      indexCounter += 1;
    }
  }

  return Array.from(byLabel.values())
    .sort((a, b) => {
      const ka = sizeSortKey(a.label, a.firstIndex);
      const kb = sizeSortKey(b.label, b.firstIndex);
      if (ka.group !== kb.group) return ka.group - kb.group;
      if (ka.rank !== kb.rank) return ka.rank - kb.rank;
      return ka.index - kb.index;
    })
    .map(({ label, available }) => ({ label, available }));
}

export interface ProductCardOfficialSource {
  url: string;
  alanAdi: string;
}

export interface ProductCardStoreLocationInput {
  district_name?: string | null;
  province_name?: string | null;
  neighborhood_name?: string | null;
  address?: string | null;
  mapsUrl?: string | null;
  placeId?: string | null;
}

export interface ProductCardLocationFact {
  ilceIlMetni: string | null;
  acikAdresMetni: string | null;
  mapsUrl: string | null;
  raftaHazirMi: boolean;
  rozetMetni: string | null;
}

export interface ProductCardFacts {
  marka: string | null;
  ozellikler: ProductQuickFact[];
  gtin: string | null;
  resmiKaynak: ProductCardOfficialSource | null;
  resmiKatalogRozeti: string | null;
  location: ProductCardLocationFact | null;
}

function kural32AsciiKatla(value: string): string {
  return value
    .replace(/İ/g, "i")
    .replace(/I/g, "i")
    .replace(/ı/g, "i")
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c");
}

const KURAL32_ASCII_TERIM_RE =
  /\b(?:vkn|iban|tckn|ettn|tc\s*kimlik(?:\s*no)?|vergi\s*(?:no|numara(?:si)?|dairesi)|alis\s*fiyat(?:i)?|toptan(?:\s*(?:alis|fiyat(?:i)?|maliyet(?:i)?))?|maliyet(?:i)?|birim\s*fiyat(?:i)?|satir\s*toplam(?:i)?|fatura\s*(?:alis|tutar(?:i)?|toplam(?:i)?|no|numara(?:si)?|seri(?:\s*no)?)|mal\s*bedeli|iskonto|tevkifat|cari\s*kod|irsaliye|purchase\s*price|wholesale\s*price|unit\s*price|line\s*total|tax\s*id)\b/;

const KURAL32_HAM_DEGER_RE =
  /\bTR\d{2}(?:\s?[0-9A-Z]{4}){5}\s?[0-9A-Z]{2}\b|\bTR\d{2}[0-9A-Z]{20,26}\b|\b[A-Z]{3}20\d{2}\d{9}\b|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;

export function kural32GizliMetinMi(value: string): boolean {
  if (!value) return false;
  if (KURAL32_HAM_DEGER_RE.test(value)) return true;
  return KURAL32_ASCII_TERIM_RE.test(kural32AsciiKatla(value));
}

export function kural32TemizKonumMetni(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (!cleaned || kural32GizliMetinMi(cleaned)) return null;
  return cleaned;
}

export function kural32GuvenliMetin(value: unknown): string {
  if (typeof value !== "string") return "";
  const ham = value.replace(/\s+/g, " ").trim();
  if (!ham) return "";
  const piiTemiz = kural32MetinTemizle(ham)
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "")
    .replace(/(?:\+?90[\s.-]*)?(?:\(\s*0?\d{3}\s*\)|0?\d{3})[\s.-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return piiTemiz && !kural32GizliMetinMi(piiTemiz) ? piiTemiz : "";
}

function guvenliHttpUrl(value: unknown): URL | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      parsed.username ||
      parsed.password
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function resmiKaynakDogrulanmisMi(verificationStatus?: string): boolean {
  const etiket = String(verificationStatus || "")
    .replace(/^[✓?✗⚠\s]+/, "")
    .trim()
    .toLocaleLowerCase("tr-TR");
  return [
    "doğrulandı",
    "dogrulandi",
    "doğrulanmış",
    "dogrulanmis",
    "verified",
    "kanitli",
    "kanıtlı",
  ].includes(etiket);
}

function resmiKaynakBilgisi(
  metadata: ReturnType<typeof normalizeProductMetadata>,
): ProductCardOfficialSource | null {
  if (metadata.itemKind === "service") return null;
  const source = metadata.manufacturerSource;
  if (!source?.url || !resmiKaynakDogrulanmisMi(source.verificationStatus)) return null;
  const parsed = guvenliHttpUrl(source.url);
  if (!parsed) return null;
  const alanAdi = parsed.hostname.toLocaleLowerCase("tr-TR").replace(/^www\./, "");
  if (!alanAdi) return null;
  return { url: parsed.toString(), alanAdi };
}

function urunRaftaHazirMi(args: {
  isService: boolean;
  stockQuantity?: number | null;
  stockStatus?: string | null;
}): boolean {
  if (args.isService) return false;
  if (args.stockQuantity != null) {
    if (!Number.isFinite(args.stockQuantity) || args.stockQuantity <= 0) return false;
  }
  const status = String(args.stockStatus || "")
    .trim()
    .toLocaleLowerCase("tr-TR");
  if (!status) return true;
  return ![
    "tükendi",
    "tukendi",
    "stokta yok",
    "mevcut değil",
    "mevcut degil",
    "out of stock",
    "unavailable",
    "siparişle",
    "siparisle",
    "ön sipariş",
    "on siparis",
  ].some((token) => status.includes(token));
}

export function guvenliMapsUrl(value: unknown): string | null {
  const parsed = guvenliHttpUrl(value);
  if (!parsed) return null;
  let decoded = parsed.toString();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    return null;
  }
  if (kural32GizliMetinMi(decoded)) return null;
  return parsed.toString();
}

function buildProductCardLocationFact(args: {
  isService: boolean;
  stockQuantity?: number | null;
  stockStatus?: string | null;
  storeLocation?: ProductCardStoreLocationInput | null;
}): ProductCardLocationFact | null {
  const raw = args.storeLocation;
  if (!raw) return null;

  const ilce = kural32TemizKonumMetni(raw.district_name);
  const il = kural32TemizKonumMetni(raw.province_name);
  const mahalle = kural32TemizKonumMetni(raw.neighborhood_name);
  const adres = kural32TemizKonumMetni(raw.address);

  let ilceIlMetni: string | null = null;
  const konumParcalari = [mahalle, ilce, il].filter(
    (parca): parca is string => Boolean(parca),
  );
  const tekilKonumParcalari = konumParcalari.filter(
    (parca, index) =>
      index === 0 ||
      parca.toLocaleLowerCase("tr-TR") !==
        konumParcalari[index - 1].toLocaleLowerCase("tr-TR"),
  );
  if (tekilKonumParcalari.length > 0) {
    ilceIlMetni = tekilKonumParcalari.join(", ");
  } else if (adres) {
    const eslesenIl = turkeyProvinces.find((p) => diakritiksizParcaIceriyorMu(adres, p.name));
    if (eslesenIl) {
      const eslesenIlce = getDistrictsForProvince(eslesenIl.name).find(
        (d) => d.toLocaleLowerCase("tr-TR") !== eslesenIl.name.toLocaleLowerCase("tr-TR") && diakritiksizParcaIceriyorMu(adres, d),
      );
      ilceIlMetni = eslesenIlce ? `${eslesenIlce}, ${eslesenIl.name}` : eslesenIl.name;
    } else {
      ilceIlMetni = adres;
    }
  }

  let acikAdresMetni: string | null = null;
  if (adres) {
    let tam = adres;
    if (ilce && !diakritiksizParcaIceriyorMu(tam, ilce)) {
      tam = `${tam}, ${ilce}`;
    }
    if (il && !diakritiksizParcaIceriyorMu(tam, il)) {
      tam = `${tam}, ${il}`;
    }
    acikAdresMetni = tam;
  } else {
    acikAdresMetni = ilceIlMetni;
  }

  let mapsUrl: string | null = null;
  if (raw.mapsUrl !== undefined) {
    mapsUrl = guvenliMapsUrl(raw.mapsUrl);
  } else if (acikAdresMetni || ilceIlMetni) {
    mapsUrl = buildOfficialGoogleMapsSearchUrl({ query: acikAdresMetni || ilceIlMetni || "", placeId: raw.placeId });
  }

  if (!ilceIlMetni && !acikAdresMetni && !mapsUrl) return null;

  const raftaHazirMi = urunRaftaHazirMi({
    isService: args.isService,
    stockQuantity: args.stockQuantity,
    stockStatus: args.stockStatus,
  });

  const rozetMetni = raftaHazirMi
    ? acikAdresMetni
      ? `${acikAdresMetni} · Rafta Hazır`
      : "Rafta Hazır"
    : null;

  return {
    ilceIlMetni,
    acikAdresMetni,
    mapsUrl,
    raftaHazirMi,
    rozetMetni,
  };
}

export function buildProductCardFacts(args: {
  brand?: string | null;
  barcode?: string | null;
  metadata?: unknown;
  variants?: unknown;
  limit?: number;
  stockStatus?: string | null;
  stockQuantity?: number | null;
  storeLocation?: ProductCardStoreLocationInput | null;
}): ProductCardFacts {
  const metadata = normalizeProductMetadata(args.metadata);
  const limit = Math.max(0, args.limit ?? 3);
  const kartAlanlari = new Set(
    productAttributesForSurface(metadata.templateKey, "card").map((definition) => definition.key),
  );

  const marka =
    metadata.itemKind !== "service" && kartAlanlari.has("brand")
      ? String(args.brand || "").trim() || null
      : null;

  const ozellikler: ProductQuickFact[] = [];

  if (metadata.itemKind === "service") {
    const service = metadata.service;
    if (service?.durationMinutes && kartAlanlari.has("durationMinutes")) {
      ozellikler.push({
        key: "durationMinutes",
        label: "Süre",
        value: `${service.durationMinutes} dk`,
      });
    }
    if (service?.priceMode && kartAlanlari.has("priceMode")) {
      ozellikler.push({
        key: "priceMode",
        label: "Fiyat biçimi",
        value: PRICE_MODE_LABELS[service.priceMode],
      });
    }
    if (service?.serviceLocation && kartAlanlari.has("serviceLocation")) {
      ozellikler.push({
        key: "serviceLocation",
        label: "Hizmet yeri",
        value: SERVICE_LOCATION_LABELS[service.serviceLocation],
      });
    }
  } else {
    ozellikler.push(
      ...metadataAttributeFacts({
        metadata,
        surface: "card",
        existingKeys: new Set(["brand"]),
      }),
    );
  }

  if (metadata.itemKind !== "service") {
    const mevcutAnahtarlar = new Set(ozellikler.map((ozellik) => ozellik.key));
    for (const varyantAlani of buildVariantOptionFacts(args.variants, metadata.templateKey, metadata.lunaInvoice)) {
      const temelAnahtar = varyantAlani.key.replace("variant:", "");
      if (mevcutAnahtarlar.has(temelAnahtar)) continue;
      ozellikler.unshift(varyantAlani);
    }
  }

  const gorulenDegerler = new Set<string>();
  const benzersiz = ozellikler.filter((ozellik) => {
    const deger = ozellik.value.trim();
    if (!deger || gorulenDegerler.has(deger)) return false;
    gorulenDegerler.add(deger);
    return true;
  });

  const gtin = metadata.itemKind === "service" ? null : normalizeGoogleGtin(args.barcode) ?? null;
  const resmiKaynak = resmiKaynakBilgisi(metadata);
  const resmiKatalogRozeti =
    resmiKaynak && gtin
      ? "Üretici Katalog Eşleşmesi · GTIN"
      : resmiKaynak
        ? "Üretici Katalog Eşleşmesi"
        : gtin
          ? "GS1 GTIN"
          : null;

  const location = buildProductCardLocationFact({
    isService: metadata.itemKind === "service",
    stockQuantity: args.stockQuantity,
    stockStatus: args.stockStatus,
    storeLocation: args.storeLocation,
  });

  return {
    marka,
    ozellikler: benzersiz.slice(0, limit),
    gtin,
    resmiKaynak,
    resmiKatalogRozeti,
    location,
  };
}

const TUTAR_BICIMI = new Intl.NumberFormat("tr-TR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function eskiFiyatYazisi(oldPriceAmount: unknown): string | null {
  const tutar = typeof oldPriceAmount === "number" ? oldPriceAmount : Number(oldPriceAmount);
  if (!Number.isFinite(tutar) || tutar <= 0) return null;
  return `${TUTAR_BICIMI.format(tutar)} ₺`;
}

export function indirimOrani(args: {
  priceAmount?: number | null;
  oldPriceAmount?: number | null;
}): number | null {
  const guncel = typeof args.priceAmount === "number" ? args.priceAmount : Number(args.priceAmount);
  const eski = typeof args.oldPriceAmount === "number" ? args.oldPriceAmount : Number(args.oldPriceAmount);
  if (!Number.isFinite(guncel) || !Number.isFinite(eski)) return null;
  if (guncel <= 0 || eski <= 0 || eski <= guncel) return null;
  const oran = Math.round(((eski - guncel) / eski) * 100);
  return oran >= 1 && oran <= 99 ? oran : null;
}

export function kartRozeti(args: {
  badgeTag?: string | null;
  priceAmount?: number | null;
  oldPriceAmount?: number | null;
}): string | null {
  const elleYazilan = String(args.badgeTag || "").trim();
  if (elleYazilan) return elleYazilan;
  const oran = indirimOrani(args);
  return oran === null ? null : `%${oran} indirim`;
}

export function tutarYazisi(tutar: number): string {
  if (typeof tutar !== "number" || !Number.isFinite(tutar) || tutar <= 0) {
    return "Fiyat sorun";
  }
  return `${TUTAR_BICIMI.format(tutar)} ₺`;
}

export function birimFiyatBilgisi(
  metadata: unknown,
  fiyatTutar: number | null,
): { miktar: string; birimFiyat: string } | null {
  if (fiyatTutar == null || !Number.isFinite(fiyatTutar) || fiyatTutar <= 0) return null;
  const normalized = normalizeProductMetadata(metadata);
  for (const attribute of normalized.attributes || []) {
    if (attribute.key !== "netQuantity") continue;
    const ham = `${Array.isArray(attribute.value) ? attribute.value.join(" ") : attribute.value ?? ""} ${attribute.unit ?? ""}`.trim();
    const eslesme = ham.match(/(\d+(?:[.,]\d+)?)\s*(kg|kilo|gr|g|lt|l|ml|cl)\b/i);
    if (!eslesme) continue;
    const sayi = Number(eslesme[1].replace(",", "."));
    if (!Number.isFinite(sayi) || sayi <= 0) continue;
    const birim = eslesme[2].toLocaleLowerCase("tr-TR");
    const agirlikMi = birim === "kg" || birim === "kilo" || birim === "gr" || birim === "g";
    const olcu = agirlikMi
      ? birim === "kg" || birim === "kilo"
        ? sayi
        : sayi / 1000
      : birim === "lt" || birim === "l"
        ? sayi
        : sayi / 1000;
    if (olcu <= 0) continue;
    const birimAd = agirlikMi ? "kg" : "L";
    const gosterilenMiktar = `${eslesme[1]} ${birim === "gr" ? "g" : birim === "lt" ? "L" : eslesme[2]}`;
    return {
      miktar: gosterilenMiktar,
      birimFiyat: `${TUTAR_BICIMI.format(fiyatTutar / olcu)} ₺/${birimAd}`,
    };
  }
  return null;
}

