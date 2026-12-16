import { describe, expect, it } from "vitest";
import { VIXREX_NIYET_SOZLUGU } from "../src/lib/vixrexNiyetSozlugu";
import { resolveVixrexIntent, resolveVixrexIntentsAll } from "../src/lib/vixrexIntentResolver";
import { handleVixrexNluMessage } from "../src/lib/vixrexNluPipeline";

describe("Vixrex Assistant 21 alan davranış denetimi", () => {
  it("21 alanın her sözlük örneği kendi alanına çözülür", () => {
    expect(VIXREX_NIYET_SOZLUGU).toHaveLength(21);

    const hatalar: string[] = [];
    for (const alan of VIXREX_NIYET_SOZLUGU) {
      for (const ornek of alan.ornekIfadeler) {
        const input = ornek.replaceAll("{deger}", "Örnek Değer");
        const bulunan = resolveVixrexIntent(input);
        if (bulunan?.anahtar !== alan.anahtar) {
          hatalar.push(`${alan.anahtar}: ${JSON.stringify(input)} -> ${bulunan?.anahtar ?? "null"}`);
        }
      }
    }

    expect(hatalar, hatalar.join("\n")).toEqual([]);
  });

  it("her tek-alan sözlük örneği resolveAll içinde yalnız kendi alanını üretir", () => {
    const hatalar: string[] = [];

    for (const alan of VIXREX_NIYET_SOZLUGU) {
      for (const ornek of alan.ornekIfadeler) {
        const input = ornek.replaceAll("{deger}", "Örnek Değer");
        const bulunan = resolveVixrexIntentsAll(input).map((a) => a.anahtar);
        if (bulunan.length !== 1 || bulunan[0] !== alan.anahtar) {
          hatalar.push(`${alan.anahtar}: ${JSON.stringify(input)} -> [${bulunan.join(", ")}]`);
        }
      }
    }

    expect(hatalar, hatalar.join("\n")).toEqual([]);
  });

  it("ayrı metin aralıklarındaki gerçek iki alan resolveAll içinde korunur", () => {
    const alanlar = resolveVixrexIntentsAll(
      "Telefonu 0212 555 44 33 yap, e-postayı info@denizteknik.com yap",
    ).map((a) => a.anahtar);

    expect(alanlar).toHaveLength(2);
    expect(new Set(alanlar)).toEqual(new Set(["telefon", "eposta"]));
  });

  it("kısa alan adı sıradan kelimenin içinden yanlış niyet üretmez", () => {
    const alanlar = resolveVixrexIntentsAll("Ailece müşterilerimize hizmet veriyoruz.");
    expect(alanlar.map((a) => a.anahtar)).not.toContain("il");
  });

  it("sökülen çöp alanlar notUnderstood döner", async () => {
    const puan = await handleVixrexNluMessage("Puanı göster");
    expect(puan.outcome).toBe("notUnderstood");

    const yolTarifi = await handleVixrexNluMessage("Yol tarifi butonunu gizle");
    expect(yolTarifi.outcome).toBe("notUnderstood");
  });

  it("çoklu niyette bir alan özel akış isterse diğer alanı kısmi başarı diye döndürmez", async () => {
    const result = await handleVixrexNluMessage(
      "Telefonu 0212 123 45 67 yap, ili İstanbul yap"
    );
    expect(result.outcome).toBe("needsClarification");
    expect(result.tumu).toBeUndefined();
  });
});
