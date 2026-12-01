import type { SupabaseClient } from "@supabase/supabase-js";
import { faturaIstekGovdesi, faturaYanitiniOku, type GoruSonucu } from "@/lib/faturaGoru";
import {
  faturaPrizAnahtari,
  geminiPrizAktifMi,
  googleFaturaInteractionBaslat,
  googleFaturaInteractionDurumOku,
  googleFaturaInteractionSil,
  openRouterPrizAnahtari,
  type GoogleFaturaUrunKarti,
} from "@/lib/faturaPriz";
import { faturaSatiriniAktar } from "@/lib/faturaPresetAktarimi";
import { islemKaydet } from "@/lib/faturaIslemKaydi";
import { islemiYukle } from "@/lib/faturaIslemOku";
import { faturaTaslakYanitiniHazirla } from "@/lib/faturaOtomatikTaslakKaydi";
import {
  akis,
  kartPresetIstekGovdesi,
  kartPresetYanitiniOku,
  URUN_KART_PRESET,
  type PresetAkis,
} from "@/lib/faturaKartPreset";
import { faturaBaslangicZamani, faturaOzetSatiri, faturaOzetiniKaydet, gecenSaniye } from "@/lib/faturaOzeti";

export const OKUMA_PRESET = "@preset/vixrex-qwen-fatura-okuma-suzme";
export const OTOMATIK_FATURA_PRESET = URUN_KART_PRESET;

export function googleKartlariBelgeAdedi(kartlar: ReadonlyArray<{ quantity: number | null }>): number | null {
  if (!kartlar.length) return null;
  if (!kartlar.every((kart) => typeof kart.quantity === "number" && Number.isFinite(kart.quantity))) return null;
  return kartlar.reduce((toplam, kart) => toplam + (kart.quantity ?? 0), 0);
}

export interface FaturaBeklemeSatirOzeti {
  ad: string;
  model: string;
  adet: number | null;
  birim: string;
  birimFiyat: number | null;
  barkod: string;
}

function beklemeSatirOzetiCikar(ham: unknown): FaturaBeklemeSatirOzeti[] | undefined {
  if (!ham || typeof ham !== "object") return undefined;
  const satirlar = (ham as { satirlar?: unknown }).satirlar;
  if (!Array.isArray(satirlar) || satirlar.length === 0) return undefined;
  const ozetler: FaturaBeklemeSatirOzeti[] = [];
  for (const item of satirlar.slice(0, 30)) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const ad = typeof r.ad === "string" ? r.ad.trim() : "";
    const model = typeof r.model === "string" ? r.model.trim() : "";
    if (!ad && !model) continue;
    ozetler.push({
      ad: ad || model,
      model,
      adet: typeof r.adet === "number" && Number.isFinite(r.adet) ? r.adet : null,
      birim: typeof r.birim === "string" ? r.birim.trim() : "",
      birimFiyat: typeof r.birimFiyat === "number" && Number.isFinite(r.birimFiyat) ? r.birimFiyat : null,
      barkod: typeof r.barkod === "string" ? r.barkod.trim() : "",
    });
  }
  return ozetler.length ? ozetler : undefined;
}

export function bekleyenFaturaYaniti(
  islemKimligi: string,
  asama: "okunuyor" | "kartlaniyor" = "okunuyor",
  okunanSatirlar?: FaturaBeklemeSatirOzeti[],
) {
  return {
    tamam: false,
    hazirlaniyor: true,
    islemKimligi,
    asama,
    mesaj: "Fatura okunuyor ve ürün kartları hazırlanıyor. Aynı faturayı tekrar yüklemene gerek yok.",
    ...(okunanSatirlar && okunanSatirlar.length > 0 ? { okunanSatirlar } : {}),
  };
}

function googleKartlariniSatirlaraCevir(kartlar: GoogleFaturaUrunKarti[]) {
  return kartlar.map((kart, sira) =>
    faturaSatiriniAktar(
      {
        satirNo: sira + 1,
        hamSatir: kart.title,
        model: kart.model ?? "",
        ad: kart.title,
        barkod: kart.barcode ?? "",
        varyant: kart.variant ?? "",
        beden: kart.size ?? "",
        marka: kart.brand ?? "",
        adet: kart.quantity,
        birim: kart.unit ?? "",
        birimFiyat: kart.unit_price,
        tutar:
          kart.unit_price !== null && kart.quantity !== null && Number.isFinite(kart.quantity)
            ? Number((kart.unit_price * kart.quantity).toFixed(2))
            : null,
        okumaGuveni: 1,
        dogrulamaDurumu: kart.official_product_url ? "Doğrulandı" : "Araştırılamadı",
        siteGorsel: kart.image_urls[0] ?? "",
        siteGorseller: kart.image_urls,
        siteSayfa: kart.official_product_url ?? "",
        siteKategori: kart.category ?? "",
        siteAciklama: kart.short_description ?? "",
        siteMarka: kart.brand ?? "",
        siteVaryant: kart.variant ?? "",
        kaynaklar: kart.grounding_sources,
      },
      "",
    ),
  );
}

async function googleArkaPlanHatasiYaz(
  admin: SupabaseClient,
  storeId: string,
  islemKimligi: string,
  discoveryState: Record<string, unknown>,
  hataKodu: string,
): Promise<void> {
  await admin
    .from("invoice_jobs")
    .update({
      discovery_state: {
        ...discoveryState,
        googleInteractionStatus: "failed",
        googleInteractionError: hataKodu,
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", islemKimligi)
    .eq("store_id", storeId);
}

async function googleArkaPlanFaturaSonucunuAl(
  admin: SupabaseClient,
  storeId: string,
  slug: string,
  islemKimligi: string,
  parmakIzi: string,
  ingestTamam: boolean,
  discoveryState: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (ingestTamam || discoveryState.googleInteractionStatus === "completed") {
    const kayit = await islemiYukle(admin, storeId, islemKimligi);
    if (!kayit?.satirlar.length) throw new Error("FATURA_KAYDI_EKSIK");
    return faturaTaslakYanitiniHazirla(admin, storeId, slug, kayit);
  }
  const interactionId = String(discoveryState.googleInteractionId ?? "").trim();
  if (discoveryState.googleInteractionStatus === "failed") {
    const kayitliHata =
      typeof discoveryState.googleInteractionError === "string" &&
      /^[A-Z_]{1,96}$/.test(discoveryState.googleInteractionError)
        ? discoveryState.googleInteractionError
        : "OKUYUCU_ISLEMI_TAMAMLANMADI";
    throw new Error(kayitliHata);
  }

  const durum = await googleFaturaInteractionDurumOku(interactionId);
  if (durum.durum === "in_progress") {
    return bekleyenFaturaYaniti(islemKimligi, "okunuyor");
  }
  if (durum.durum === "failed") {
    const hataKodu = /^[A-Z_]{1,96}$/.test(durum.hata) ? durum.hata : "OKUYUCU_ISLEMI_TAMAMLANMADI";
    await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, discoveryState, hataKodu);
    await googleFaturaInteractionSil(interactionId);
    throw new Error(hataKodu);
  }
  if (!durum.kartlar.length) {
    await googleArkaPlanHatasiYaz(admin, storeId, islemKimligi, discoveryState, "FOTOGRAFTA_YAZI_YOK");
    await googleFaturaInteractionSil(interactionId);
    throw new Error("FOTOGRAFTA_YAZI_YOK");
  }

  const satirlar = googleKartlariniSatirlaraCevir(durum.kartlar);
  const belgeAdedi = googleKartlariBelgeAdedi(durum.kartlar);
  const beklemeVar = satirlar.some((satir) => satir.sonuc !== "kanitli");
  const aramaDurumu = {
    erisimHatasi: false,
    sonrakiSatir: satirlar.length,
    presetCevabi: {
      asamaKullanimlari: {
        okuma: durum.kullanim,
        kart: null,
      },
    },
  };

  const id = await islemKaydet({
    slug,
    parmakIzi,
    belgeAdedi,
    belgeToplami: null,
    tedarikci: "",
    tedarikciVergiNo: "",
    tedarikciAdres: "",
    tedarikciSite: "",
    tedarikciIz: null,
    satirlar,
    belgeTuru: "fatura",
    belgeNo: "",
    belgeTarihi: "",
    malBedeli: null,
    kdvTutari: null,
    indirimTutari: null,
    odenecekToplam: null,
    aramaDurumu,
  });
  if (!id || id !== islemKimligi) throw new Error("FATURA_KAYDI_EKSIK");

  const { error: guncellemeHatasi } = await admin
    .from("invoice_jobs")
    .update({
      status: beklemeVar ? "inceleme" : "eslestirme",
      document_adet: belgeAdedi,
      document_type: "fatura",
      discovery_state: {
        ...discoveryState,
        googleInteractionStatus: "completed",
        ...aramaDurumu,
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", islemKimligi)
    .eq("store_id", storeId);

  await googleFaturaInteractionSil(interactionId);
  if (guncellemeHatasi) throw new Error("FATURA_KAYDI_EKSIK");
  return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor", beklemeSatirOzetiCikar({ satirlar }));
}

/** Sahiplik dosya API'sinde doğrulanır. Bu köprü araştırma veya ürün kararı vermez. */
export async function faturayiArkaPlanaGonder(
  admin: SupabaseClient,
  storeId: string,
  parmakIzi: string,
  goruntu: string | string[],
): Promise<string> {
  if (geminiPrizAktifMi()) {
    let acilanInteractionId: string | null = null;
    try {
      const { data: mevcutIs } = await admin
        .from("invoice_jobs")
        .select("id,status,ingest_complete,discovery_state")
        .eq("store_id", storeId)
        .eq("document_fingerprint", parmakIzi)
        .maybeSingle();
      const mevcutDiscovery =
        mevcutIs?.discovery_state &&
        typeof mevcutIs.discovery_state === "object" &&
        !Array.isArray(mevcutIs.discovery_state)
          ? (mevcutIs.discovery_state as Record<string, unknown>)
          : null;
      const mevcutGoogleDurumu =
        typeof mevcutDiscovery?.googleInteractionStatus === "string"
          ? mevcutDiscovery.googleInteractionStatus
          : null;
      if (
        typeof mevcutIs?.id === "string" &&
        mevcutIs.id &&
        (mevcutIs.ingest_complete === true ||
          mevcutGoogleDurumu === "in_progress" ||
          mevcutGoogleDurumu === "queued")
      ) {
        return mevcutIs.id;
      }

      const { interactionId, status: baslangicDurumu } = await googleFaturaInteractionBaslat(goruntu);
      acilanInteractionId = interactionId;
      const simdi = new Date().toISOString();
      const yeniDiscovery = {
        googleInteractionId: interactionId,
        googleInteractionStatus: baslangicDurumu === "queued" ? "queued" : "in_progress",
        googleInteractionBaslangic: simdi,
      };

      if (typeof mevcutIs?.id === "string" && mevcutIs.id) {
        const { data: guncelIs, error: guncellemeHatasi } = await admin
          .from("invoice_jobs")
          .update({
            status: "inceleme",
            document_type: "fatura",
            discovery_state: yeniDiscovery,
            updated_at: simdi,
          })
          .eq("id", mevcutIs.id)
          .eq("store_id", storeId)
          .eq("ingest_complete", false)
          .select("id")
          .maybeSingle();
        if (guncellemeHatasi || typeof guncelIs?.id !== "string" || !guncelIs.id) {
          throw new Error("OKUYUCU_ISLEYICI_HAZIR_DEGIL");
        }
        return guncelIs.id;
      }

      const { data: isKaydi, error: kayitHatasi } = await admin
        .from("invoice_jobs")
        .insert({
          store_id: storeId,
          document_fingerprint: parmakIzi,
          status: "inceleme",
          document_type: "fatura",
          discovery_state: yeniDiscovery,
          updated_at: simdi,
        })
        .select("id")
        .single();
      if (kayitHatasi || typeof isKaydi?.id !== "string" || !isKaydi.id) {
        throw new Error("OKUYUCU_ISLEYICI_HAZIR_DEGIL");
      }
      return isKaydi.id;
    } catch (hata) {
      if (acilanInteractionId) {
        await googleFaturaInteractionSil(acilanInteractionId);
      }
      if (hata instanceof Error && hata.message === "FOTOGRAFTA_YAZI_YOK") throw hata;
      const hataMesaji = (hata instanceof Error ? hata.message : String(hata ?? "BILINMEYEN_HATA"))
        .replace(/([?&]key=)[^&\s"']+/gi, "$1***")
        .replace(/(x-goog-api-key[:=]\s*|Bearer\s+)\S+/gi, "$1***")
        .replace(/AIza[0-9A-Za-z_-]{10,}/g, "***")
        .slice(0, 200);
      console.warn("[faturaArkaPlanIslemi] Google Gemini cagrisi basarisiz, OpenRouter yedek hattina devrediliyor:", hataMesaji);
    }
  }
  const anahtar = openRouterPrizAnahtari() || faturaPrizAnahtari();
  if (!anahtar) throw new Error("OKUYUCU_HAZIR_DEGIL");
  const body = { ...faturaIstekGovdesi(goruntu), model: OKUMA_PRESET };
  const { data, error } = await admin.rpc("enqueue_invoice_provider_job", {
    p_store_id: storeId,
    p_fingerprint: parmakIzi,
    p_body: body,
    p_api_key: anahtar,
  });
  if (error || data?.success !== true || typeof data.id !== "string") {
    throw new Error("OKUYUCU_ISLEYICI_HAZIR_DEGIL");
  }
  return data.id;
}

/** Provider'ın gerçek sonucu, aynı mağazaya ait private işten okunur. */
export async function arkaPlanFaturaSonucunuAl(
  admin: SupabaseClient,
  storeId: string,
  slug: string,
  islemKimligi: string,
): Promise<Record<string, unknown>> {
  if (typeof admin.from === "function") {
    const { data: isKaydi } = await admin
      .from("invoice_jobs")
      .select("document_fingerprint,ingest_complete,discovery_state")
      .eq("id", islemKimligi)
      .eq("store_id", storeId)
      .maybeSingle();
    const discoveryState =
      isKaydi?.discovery_state &&
      typeof isKaydi.discovery_state === "object" &&
      !Array.isArray(isKaydi.discovery_state)
        ? (isKaydi.discovery_state as Record<string, unknown>)
        : null;
    if (
      discoveryState &&
      typeof discoveryState.googleInteractionId === "string" &&
      discoveryState.googleInteractionId.trim()
    ) {
      const parmakIzi =
        typeof isKaydi?.document_fingerprint === "string" ? isKaydi.document_fingerprint : "";
      const ingestTamam = isKaydi?.ingest_complete === true;
      return googleArkaPlanFaturaSonucunuAl(
        admin,
        storeId,
        slug,
        islemKimligi,
        parmakIzi,
        ingestTamam,
        discoveryState,
      );
    }
  }
  const { data: sonuc, error } = await admin.rpc("get_invoice_provider_response", {
    p_store_id: storeId,
    p_job_id: islemKimligi,
  });
  if (error) throw new Error("OKUYUCU_ISLEYICI_HAZIR_DEGIL");
  if (!sonuc) throw new Error("FATURA_ISLEMI_BULUNAMADI");
  if (sonuc.state === "queued") return bekleyenFaturaYaniti(islemKimligi, sonuc.stage === "cards" ? "kartlaniyor" : "okunuyor", sonuc.stage === "cards" ? beklemeSatirOzetiCikar(sonuc.readResult) : undefined);
  if (sonuc.state === "failed") throw new Error(typeof sonuc.error === "string" && /^[A-Z_]{1,96}$/.test(sonuc.error) ? sonuc.error : "OKUYUCU_ISLEMI_TAMAMLANMADI");
  if (sonuc.state === "processed") {
    const kayit = await islemiYukle(admin, storeId, islemKimligi);
    if (!kayit?.satirlar.length) throw new Error("FATURA_KAYDI_EKSIK");
    return faturaTaslakYanitiniHazirla(admin, storeId, slug, kayit);
  }
  if (sonuc.state !== "received" || typeof sonuc.body !== "string" || typeof sonuc.fingerprint !== "string") {
    throw new Error("OKUYUCU_EKSIK_CEVAP");
  }
  try {
    const httpStatus = Number(sonuc.httpStatus);
    if (!Number.isInteger(httpStatus) || httpStatus < 200 || httpStatus > 599) throw new Error("OKUYUCU_CEVAP_VERMEDI");
    const cevap = new Response(sonuc.body, {
      status: httpStatus,
      headers: { "content-type": typeof sonuc.contentType === "string" ? sonuc.contentType : "application/json" },
    });
    // Fatura okuyucusu ile ürün kartı preset'i farklı JSON sözleşmeleri üretir.
    // İlk sonucu yalnızca bir kez okur, ikinciyi row_id ile eşleştirir.
    let okuma: GoruSonucu;
    let kartCevabi: unknown;
    let asamaKullanimlari: unknown;
    let islemAkisi: PresetAkis = akis();
    if (sonuc.stage === "reading") {
      okuma = await faturaYanitiniOku(cevap);
      if (!okuma.satirlar.length) throw new Error("FOTOGRAFTA_YAZI_YOK");
      islemAkisi = akis();
      const ikinci = await admin.rpc("advance_invoice_provider_job", {
        p_store_id: storeId,
        p_job_id: islemKimligi,
        p_read_result: { ...okuma, presetAkis: islemAkisi },
        p_body: kartPresetIstekGovdesi(okuma, islemAkisi),
        p_api_key: openRouterPrizAnahtari() || faturaPrizAnahtari(),
      });
      if (ikinci.error || ikinci.data?.success !== true) throw new Error("KART_ISLEYICI_HAZIR_DEGIL");
      return bekleyenFaturaYaniti(islemKimligi, "kartlaniyor", beklemeSatirOzetiCikar(okuma));
    } else if (sonuc.stage === "cards") {
      const ilkOkuma = sonuc.readResult as (GoruSonucu & { presetAkis?: unknown }) | null;
      if (!ilkOkuma || !Array.isArray(ilkOkuma.satirlar) || !ilkOkuma.satirlar.length) {
        throw new Error("OKUYUCU_EKSIK_CEVAP");
      }
      islemAkisi =
        ilkOkuma.presetAkis === "mevcut"
          ? "mevcut"
          : ilkOkuma.presetAkis === "yeni"
            ? "yeni"
            : akis();
      const kart = await kartPresetYanitiniOku(cevap, ilkOkuma, islemAkisi);
      okuma = kart.sonuc;
      kartCevabi = kart.kartCevabi;
      asamaKullanimlari = {
        okuma: { gercekMaliyet: ilkOkuma.gercekMaliyet, girdiToken: ilkOkuma.girdiToken,
          ciktiToken: ilkOkuma.ciktiToken, akilToken: ilkOkuma.akilToken },
        kart: kart.kullanim,
      };
    } else {
      throw new Error("OKUYUCU_EKSIK_CEVAP");
    }
    const satirlar = okuma.satirlar.map((s) => faturaSatiriniAktar(s, ""));
    const id = await islemKaydet({
      slug, parmakIzi: sonuc.fingerprint, providerJobId: islemKimligi,
      belgeAdedi: okuma.belgeAdedi, belgeToplami: okuma.belgeToplami,
      tedarikci: "", tedarikciVergiNo: "",
      tedarikciAdres: "", tedarikciSite: okuma.tedarikciSite,
      tedarikciIz: null, satirlar,
      belgeTuru: okuma.belgeTuru, belgeNo: "", belgeTarihi: "",
      malBedeli: okuma.malBedeli, kdvTutari: okuma.kdvTutari,
      indirimTutari: null, odenecekToplam: okuma.odenecekToplam,
      belgeUyarisi: (okuma.uyarilar ?? []).join(" · "),
      aramaDurumu: {
        erisimHatasi: satirlar.some((s) => s.dogrulamaDurumu?.includes("Araştırılamadı")),
        sonrakiSatir: satirlar.length,
        presetCevabi: { belgeEkleri: {}, gruplar: okuma.gruplar,
          uyarilar: okuma.uyarilar, kartCevabi, asamaKullanimlari },
      },
    });
    if (id !== islemKimligi) throw new Error("FATURA_KAYDI_EKSIK");
    const kayit = await islemiYukle(admin, storeId, islemKimligi);
    if (!kayit?.satirlar.length) throw new Error("FATURA_KAYDI_EKSIK");
    return faturaTaslakYanitiniHazirla(admin, storeId, slug, kayit);
  } catch (err) {
    const kod = err instanceof Error && /^[A-Z_]{1,96}$/.test(err.message) ? err.message : "OKUYUCU_CEVAP_VERMEDI";
    await faturaOzetiniKaydet(admin, storeId, islemKimligi, faturaOzetSatiri({
      islemKimligi, satirSayisi: 0, kartSayisi: 0, gorselliSayisi: 0,
      sureSaniye: gecenSaniye(await faturaBaslangicZamani(admin, storeId, islemKimligi)), hataKodu: kod,
    }));
    // Geçici DB yazma/okuma hatasında alınmış cevabı harcamadan sonraki GET ile yeniden kaydet.
    if (!["FATURA_KAYDI_EKSIK", "KART_ISLEYICI_HAZIR_DEGIL"].includes(kod)) {
      await admin.rpc("fail_invoice_provider_job", { p_store_id: storeId, p_job_id: islemKimligi, p_error: kod });
    }
    throw new Error(kod);
  }
}

export function arkaPlanFaturaHatasi(kod: string): string {
  if (kod === "OKUYUCU_ISLEYICI_HAZIR_DEGIL") return "Otomatik fatura işleyicisi şu anda hazır değil. Ürün oluşturulmadı.";
  if (kod === "OKUYUCU_MODEL_BULUNAMADI") return "Fatura okuyucu modeline şu anda erişilemiyor. Ürün kartları tamamlanmadı.";
  if (kod === "OKUYUCU_UCRETSIZ_KOTA_DOLDU") return "Fatura okuyucu günlük model sınırına ulaştı. Ürün kartları tamamlanmadı.";
  if (kod === "OKUYUCU_BAKIYE_BITTI") return "Fatura okuyucu fatura işlemini tamamlayamadı. Hesabın kullanım durumunu kontrol edin.";
  if (kod === "FOTOGRAFTA_YAZI_YOK") return "Fotoğraftan ürün satırı alınamadı. Ürün oluşturulmadı.";
  if (kod === "FATURA_KAYDI_EKSIK") return "Gerçek sonuç alındı ancak kaydı henüz tamamlanmadı. Aynı işlemden devam edebilirsin.";
  if (kod === "KART_ISLEYICI_HAZIR_DEGIL") return "Fatura okundu ancak ürün kartı aşaması başlatılamadı. Aynı işlemden devam et.";
  if (kod === "KART_SATIRLARI_ESLESMEDI") return "Kart yanıtındaki ürün kimlikleri faturayla eşleşmedi; yanlış karta bilgi yazılmadı.";
  if (kod === "KART_YANITI_COZULEMEDI") return "İkinci preset JSON yanıtı doğrulanamadı; ürün kartı kaydedilmedi.";
  if (kod === "KART_KAPSAMI_EKSIK") return "Faturanın bazı satırları için ürün kartı oluşmadı; hiçbir şey kaydedilmedi. Faturayı aynı fotoğrafla yeniden yükle, kayıtlı cevap yeniden okunur.";
  return "Fatura işleyicisi ürün hazırlamayı tamamlayamadı. Eksik cevap ürün kartı olarak kaydedilmedi.";
}

const TEKRAR_DENENEBILIR = new Set(["KART_YANITI_COZULEMEDI", "KART_SATIRLARI_ESLESMEDI", "KART_KAPSAMI_EKSIK"]);

export async function basarisizKartIsiniTekrarDene(
  admin: SupabaseClient,
  storeId: string,
  islemKimligi: string,
): Promise<boolean> {
  const { data } = await admin
    .from("invoice_provider_runs")
    .select("state,stage,error_code,response_body")
    .eq("store_id", storeId)
    .eq("job_id", islemKimligi)
    .maybeSingle();
  if (!data || data.state !== "failed" || data.stage !== "cards") return false;
  if (!TEKRAR_DENENEBILIR.has(String(data.error_code ?? ""))) return false;
  if (typeof data.response_body !== "string" || !data.response_body.trim()) return false;
  const { error } = await admin
    .from("invoice_provider_runs")
    .update({ state: "received", error_code: null, finished_at: null })
    .eq("store_id", storeId)
    .eq("job_id", islemKimligi)
    .eq("state", "failed");
  return !error;
}
