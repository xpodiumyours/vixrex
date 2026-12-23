"use client";

import { useState, type ReactNode } from "react";
import type {
  ProductQuickFact,
  ProductVariantOptionGroup,
} from "@/lib/productCardPresentation";
import type { ProductManufacturerSource } from "@/lib/productRichData";
import ManufacturerProductSource from "@/components/ManufacturerProductSource";
import { MapPinIcon } from "@/lib/vitrinBrandIcons";
import {
  buildOfficialGoogleMapsDirectionsUrl,
  buildOfficialGoogleMapsSearchUrl,
} from "@/lib/googleMapsUrls";
import { vitrinGorunum } from "@/lib/vitrinGorunum";

export function productMapsUrl(
  value: string | null | undefined,
  placeId?: string | null,
): string | null {
  return buildOfficialGoogleMapsSearchUrl({ query: value, placeId });
}

const COGRAFI_OLMAYAN_BOLGE_DESENLERI = [
  "magaza stogu",
  "magazada",
  "stokta",
  "rafta",
  "isletmede",
  "isletme stogu",
  "depoda",
  "depo stogu",
].map((ifade) => new RegExp(`(?:^|\\s)${ifade}(?:$|\\s)`));

export function bolgeHaritadaAranabilirMi(region: string): boolean {
  const temiz = String(region || "").trim();
  if (!temiz) return false;
  const katlanmis = temiz
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!katlanmis) return false;
  return !COGRAFI_OLMAYAN_BOLGE_DESENLERI.some((desen) => desen.test(katlanmis));
}

export function productImageAlt(parts: {
  name?: string | null;
  storeName?: string | null;
  locality?: string | null;
}): string {
  return [parts.name, parts.storeName, parts.locality]
    .map((parca) => String(parca || "").trim())
    .filter(Boolean)
    .join(" - ");
}

export function productLocationLabel(parts: {
  neighborhoodName?: string | null;
  districtName?: string | null;
  provinceName?: string | null;
}): string {
  return [
    String(parts.neighborhoodName || "").trim(),
    String(parts.districtName || "").trim(),
    String(parts.provinceName || "").trim(),
  ]
    .filter((parca, index, dizi) => Boolean(parca) && dizi.indexOf(parca) === index)
    .join(", ");
}

export function stockTone(status?: string | null): string {
  const value = String(status || "").toLocaleLowerCase("tr-TR");
  if (value.includes("tükendi")) return "text-red-300";
  if (value.includes("son") || value.includes("az") || value.includes("sınırl")) {
    return "text-amber-300";
  }
  return "text-emerald-300";
}

export function formatVariantPrice(amount: number, currency?: string): string {
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: currency || "TRY",
    maximumFractionDigits: 2,
  }).format(amount);
}

interface ProductLocationPanelProps {
  isService: boolean;
  fulfillmentRegion?: string | null;
  storeLocationLabel?: string | null;
  storeAddress?: string | null;
  storeMapUrl?: string | null;
  storePlaceId?: string | null;
}

export function ProductLocationPanel({
  isService,
  fulfillmentRegion,
  storeLocationLabel,
  storeAddress,
  storeMapUrl,
  storePlaceId,
}: ProductLocationPanelProps) {
  const rawRegion = String(fulfillmentRegion || "").trim();
  const region = bolgeHaritadaAranabilirMi(rawRegion) ? rawRegion : "";
  const label = String(storeLocationLabel || "").trim();
  const address = String(storeAddress || "").trim();
  const addressFarkli = Boolean(address) && address !== label;
  const regionMapUrl = productMapsUrl(region);
  const directionsUrl =
    storeMapUrl ||
    buildOfficialGoogleMapsDirectionsUrl({
      destination: address || label,
      placeId: storePlaceId,
    });

  return (
    <div className="mt-4 rounded-2xl border border-blue-500/20 bg-gradient-to-br from-blue-500/10 to-cyan-500/5 px-3.5 py-3">
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500/15">
          <MapPinIcon className="h-4 w-4 text-blue-300" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          {region ? (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-blue-300">
                  {isService ? "Hizmet bölgesi" : "Ürün konumu / teslim bölgesi"}
                </p>
                <p className="mt-0.5 truncate text-xs font-semibold leading-5 text-slate-200">{region}</p>
              </div>
              {regionMapUrl ? (
                <a
                  href={regionMapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-8 shrink-0 items-center text-xs font-extrabold text-blue-400 hover:text-blue-300"
                >
                  Haritada ara →
                </a>
              ) : null}
            </div>
          ) : null}
          {label || address ? (
            <div className={region ? "mt-2 border-t border-white/10 pt-2" : ""}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    İşletme konumu
                  </p>
                  {label ? (
                    <p className="mt-0.5 truncate text-xs font-semibold leading-5 text-slate-200">{label}</p>
                  ) : null}
                  {addressFarkli ? (
                    <p className="mt-0.5 truncate text-xs font-semibold leading-5 text-slate-300">{address}</p>
                  ) : null}
                </div>
                {directionsUrl ? (
                  <a
                    href={directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-8 shrink-0 items-center text-xs font-extrabold text-blue-400 hover:text-blue-300"
                  >
                    Yol Tarifi ↗
                  </a>
                ) : null}
              </div>
            </div>
          ) : null}
          {!region && !label && !address ? (
            <p className="text-xs font-semibold leading-5 text-slate-300">
              Bu {isService ? "hizmet" : "ürün"} için konum bilgisi eklenmemiş.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export interface ProductInfoBodyProps {
  isService: boolean;
  category?: string | null;
  name: string;
  brand?: string | null;
  heading: "h1" | "h2";
  headingId?: string;
  displayedPrice: string;
  discountPercent?: number | null;
  oldPriceText?: string | null;
  badge?: string | null;
  unitPrice?: { miktar: string; birimFiyat: string } | null;
  variantGroups: ProductVariantOptionGroup[];
  selectedOptions: Record<string, string>;
  onSelectOption: (key: string, value: string) => void;
  isOptionAvailable: (key: string, value: string) => boolean;
  variantSelectionError?: string | null;
  variantSectionId?: string;
  highlightVariantSelector?: boolean;
  stockStatus?: string | null;
  stockQuantity?: number | null;
  facts: ProductQuickFact[];
  manufacturerSource?: ProductManufacturerSource;
  fulfillmentRegion?: string | null;
  storeLocationLabel?: string | null;
  storeAddress?: string | null;
  storeMapUrl?: string | null;
  description?: string | null;
  clampDescription?: boolean;
  locationVariant?: "panel" | "strip";
  children?: ReactNode;
}

export function ProductInfoBody({
  isService,
  category,
  name,
  brand,
  heading,
  headingId,
  displayedPrice,
  discountPercent,
  oldPriceText,
  badge,
  unitPrice,
  variantGroups,
  selectedOptions,
  onSelectOption,
  isOptionAvailable,
  variantSelectionError = null,
  variantSectionId,
  highlightVariantSelector = false,
  stockStatus,
  stockQuantity,
  facts,
  manufacturerSource,
  fulfillmentRegion,
  storeLocationLabel,
  storeAddress,
  storeMapUrl,
  description,
  clampDescription = false,
  locationVariant = "panel",
  children,
}: ProductInfoBodyProps) {
  const Heading = heading;
  const marka = String(brand || "").trim();
  const kategori = String(category || "").trim();
  const etiket = [marka, kategori].filter(Boolean).join(" · ");
  const stokDurumu = String(stockStatus || "").trim();
  const [factsOpen, setFactsOpen] = useState(false);
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const visibleFacts = factsOpen || facts.length <= 4 ? facts : facts.slice(0, 4);
  const hiddenFactsCount = Math.max(0, facts.length - 4);
  const normalizedDescription = String(description || "").trim();
  const descriptionIsLong = normalizedDescription.length > 160 || normalizedDescription.split("\n").length > 3;
  const showDescriptionToggle = descriptionIsLong;
  const descriptionClampClass = showDescriptionToggle && !descriptionOpen ? "line-clamp-3" : "";
  const stokEtiketi = [stokDurumu, stockQuantity != null ? `${stockQuantity} adet` : ""]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      {etiket ? (
        <p className="text-[10px] font-extrabold uppercase tracking-[0.13em] text-slate-400">
          {etiket}
        </p>
      ) : null}
      <Heading
        id={headingId}
        className="mt-1 text-[17px] font-extrabold leading-snug tracking-tight text-white sm:text-2xl lg:text-[26px]"
      >
        {name}
      </Heading>

      <div className="mt-1.5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <p className={`text-[19px] font-black sm:text-2xl ${vitrinGorunum.fiyat.ana}`}>{displayedPrice}</p>
            {discountPercent != null ? (
              <span className={`${vitrinGorunum.rozet.indirim} px-1.5 py-0.5 text-[10px] font-black`}>
                %{discountPercent}
              </span>
            ) : null}
            {oldPriceText ? (
              <span className={`text-sm font-medium ${vitrinGorunum.fiyat.eski}`}>{oldPriceText}</span>
            ) : null}
            {badge ? (
              <span
                className={`${vitrinGorunum.rozet.gorsel} px-2 py-0.5 text-[10px] font-extrabold shadow-md`}
              >
                {badge}
              </span>
            ) : null}
          </div>
          {unitPrice ? (
            <p
              className={`mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] font-semibold ${vitrinGorunum.fiyat.birim}`}
            >
              <span>{unitPrice.miktar}</span>
              <span aria-hidden="true">·</span>
              <span className={vitrinGorunum.fiyat.birimDeger}>{unitPrice.birimFiyat}</span>
            </p>
          ) : null}
        </div>
        {!isService && stokEtiketi ? (
          <p className={`shrink-0 text-right text-[11px] font-extrabold ${stockTone(stokDurumu)}`}>
            {stokEtiketi}
          </p>
        ) : null}
      </div>

      {!isService && variantGroups.length > 0 ? (
        <div
          id={variantSectionId}
          className={`mt-2.5 space-y-2.5 ${
            highlightVariantSelector
              ? "rounded-xl border border-amber-400/55 bg-amber-500/10 p-2.5"
              : "border-t border-white/10 pt-2.5"
          }`}
        >
          {variantGroups.map((group) => {
            const missingSelection = !selectedOptions[group.key];
            const isSizeGroup =
              group.key === "size" ||
              group.key === "beden" ||
              group.label.toLocaleLowerCase("tr-TR").includes("beden");
            const alertMessage =
              variantSelectionError && missingSelection
                ? isSizeGroup
                  ? "Lütfen beden seçin"
                  : "Lütfen seçenek belirleyin"
                : null;
            return (
              <div key={group.key}>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    {group.label}
                  </p>
                  {alertMessage ? (
                    <span role="alert" className="text-[11px] font-bold text-amber-300">
                      {alertMessage}
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {group.values.map((value) => {
                    const selected = selectedOptions[group.key] === value;
                    const available = isOptionAvailable(group.key, value);
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => onSelectOption(group.key, value)}
                        disabled={!available}
                        className={`min-h-8 rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
                          selected
                            ? "border-blue-400 bg-blue-500/20 text-white ring-2 ring-blue-400/15"
                            : available
                              ? "border-white/10 bg-white/[0.03] text-slate-300 hover:border-blue-500/35"
                              : "cursor-not-allowed border-white/5 bg-white/[0.02] text-slate-500 line-through opacity-45"
                        }`}
                        aria-pressed={selected}
                        aria-disabled={!available ? "true" : undefined}
                      >
                        {value}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {children}

      {facts.length > 0 ? (
        <div className="mt-5">
          <dl className="flex flex-col">
            {visibleFacts.map((fact) => (
              <div
                key={fact.key}
                className="flex items-baseline justify-between gap-4 border-b border-white/8 py-2 last:border-b-0"
              >
                <dt className="shrink-0 text-[11px] font-semibold text-slate-400">{fact.label}</dt>
                <dd className="min-w-0 break-words text-right text-xs font-bold leading-5 text-slate-200">
                  {fact.value}
                </dd>
              </div>
            ))}
          </dl>
          {hiddenFactsCount > 0 ? (
            <button
              type="button"
              onClick={() => setFactsOpen((current) => !current)}
              className="mt-2 inline-flex min-h-8 items-center text-[11px] font-extrabold text-blue-300 hover:text-blue-200"
            >
              {factsOpen ? "Özellikleri gizle" : `Tüm özellikleri gör (+${hiddenFactsCount})`}
            </button>
          ) : null}
        </div>
      ) : null}

      <ManufacturerProductSource source={manufacturerSource} />

      {locationVariant === "strip" ? (
        (() => {
          const konumMetni = String(storeLocationLabel || storeAddress || "").trim();
          const yolTarifiUrl =
            storeMapUrl ||
            buildOfficialGoogleMapsDirectionsUrl({
              destination: String(storeAddress || storeLocationLabel || "").trim(),
            });
          if (!konumMetni && !yolTarifiUrl) return null;
          return (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <p className="min-w-0 truncate text-xs font-semibold text-slate-300">
                <span className="mr-1.5 text-blue-300">📍</span>
                {konumMetni || (isService ? "Hizmet konumu" : "Mağaza konumu")}
              </p>
              {yolTarifiUrl ? (
                <a
                  href={yolTarifiUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-8 shrink-0 items-center text-xs font-extrabold text-blue-400 hover:text-blue-300"
                >
                  Yol Tarifi ↗
                </a>
              ) : null}
            </div>
          );
        })()
      ) : (
        <ProductLocationPanel
          isService={isService}
          fulfillmentRegion={fulfillmentRegion}
          storeLocationLabel={storeLocationLabel}
          storeAddress={storeAddress}
          storeMapUrl={storeMapUrl}
        />
      )}

      {normalizedDescription ? (
        <div className="mt-5">
          <p
            className={`whitespace-pre-wrap text-sm font-medium leading-6 text-slate-300 ${
              showDescriptionToggle ? descriptionClampClass : clampDescription ? "line-clamp-3" : ""
            }`}
          >
            {normalizedDescription}
          </p>
          {showDescriptionToggle ? (
            <button
              type="button"
              onClick={() => setDescriptionOpen((current) => !current)}
              className="mt-2 inline-flex min-h-8 items-center text-[11px] font-extrabold text-blue-300 hover:text-blue-200"
            >
              {descriptionOpen ? "Daralt" : "Devamını gör"}
            </button>
          ) : null}
        </div>
      ) : null}

    </>
  );
}
