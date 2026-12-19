import { describe, expect, it, vi } from "vitest";
import { sahipDurumlariniKaydet, type SahipDurumu } from "@/lib/faturaIslemOku";

const ISLEM = "22222222-2222-4222-8222-222222222222";

function guncellemeler(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    satirSirasi: i,
    sahipDurumu: {
      satisFiyati: String(i + 1),
      stok: "1",
      stokOnaylandi: true,
      kategoriId: "",
      onayli: true,
      esnafGorselleri: [],
    } satisfies SahipDurumu,
  }));
}

function sahteAdmin(rpc: ReturnType<typeof vi.fn>) {
  return { rpc } as never;
}

function basariliRpc() {
  return vi.fn(async (_ad: string, args: { p_updates: unknown[] }) => ({
    data: { success: true, kaydedilen: args.p_updates.length },
    error: null,
  }));
}

function cagriArgs(rpc: ReturnType<typeof vi.fn>, sira: number) {
  const cagri = rpc.mock.calls[sira] as [string, { p_store_id: string; p_job_id: string; p_updates: Array<{ satirSirasi: number }> }];
  return cagri[1];
}

describe("sahipDurumlariniKaydet RPC dilimleme", () => {
  it("150 güncellemede 100 + 50 iki çağrı yapar, mutlak satır sırası korunur", async () => {
    const rpc = basariliRpc();
    const sonuc = await sahipDurumlariniKaydet(sahteAdmin(rpc), "store-1", ISLEM, guncellemeler(150));

    expect(sonuc).toEqual({ durum: "tamam", kaydedilen: 150 });
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc.mock.calls[0][0]).toBe("save_invoice_owner_state");
    expect(cagriArgs(rpc, 0).p_store_id).toBe("store-1");
    expect(cagriArgs(rpc, 0).p_job_id).toBe(ISLEM);
    expect(cagriArgs(rpc, 0).p_updates).toHaveLength(100);
    expect(cagriArgs(rpc, 0).p_updates.map((u) => u.satirSirasi)).toEqual(
      Array.from({ length: 100 }, (_, i) => i),
    );
    expect(cagriArgs(rpc, 1).p_updates).toHaveLength(50);
    expect(cagriArgs(rpc, 1).p_updates.map((u) => u.satirSirasi)).toEqual(
      Array.from({ length: 50 }, (_, i) => i + 100),
    );
  });

  it("tam 100 güncelleme tek çağrıdır", async () => {
    const rpc = basariliRpc();
    expect(await sahipDurumlariniKaydet(sahteAdmin(rpc), "store-1", ISLEM, guncellemeler(100))).toEqual({
      durum: "tamam",
      kaydedilen: 100,
    });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("101 güncelleme 100 + 1 iki çağrıdır", async () => {
    const rpc = basariliRpc();
    expect(await sahipDurumlariniKaydet(sahteAdmin(rpc), "store-1", ISLEM, guncellemeler(101))).toEqual({
      durum: "tamam",
      kaydedilen: 101,
    });
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(cagriArgs(rpc, 1).p_updates.map((u) => u.satirSirasi)).toEqual([100]);
  });

  it("ikinci dilim hata dönerse false döner ve sonraki dilim denenmez", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({ data: { success: true, kaydedilen: 100 }, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    const sonuc = await sahipDurumlariniKaydet(sahteAdmin(rpc), "store-1", ISLEM, guncellemeler(250));
    expect(sonuc).toEqual({ durum: "hata", kaydedilen: 100, toplam: 250 });
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it("dilim kaydedilen sayısı dilim uzunluğuyla uyuşmazsa false döner", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({ data: { success: true, kaydedilen: 99 }, error: null });
    expect(await sahipDurumlariniKaydet(sahteAdmin(rpc), "store-1", ISLEM, guncellemeler(100))).toEqual({
      durum: "hata",
      kaydedilen: 99,
      toplam: 100,
    });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("hiçbir çağrı 100 güncellemeden fazla taşımaz", async () => {
    const rpc = basariliRpc();
    await sahipDurumlariniKaydet(sahteAdmin(rpc), "store-1", ISLEM, guncellemeler(500));
    expect(rpc).toHaveBeenCalledTimes(5);
    for (let i = 0; i < 5; i += 1) {
      expect(cagriArgs(rpc, i).p_updates).toHaveLength(100);
    }
  });

  it("yinelenen satır sırası ilk RPC çağrısından önce reddedilir", async () => {
    const rpc = basariliRpc();
    const liste = guncellemeler(2);
    liste[1].satirSirasi = 0;
    const sonuc = await sahipDurumlariniKaydet(sahteAdmin(rpc), "store-1", ISLEM, liste);
    expect(sonuc.durum).toBe("gecersiz");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("RPC hatası 'bulunamadı' sayılmaz; ilerleme bilgisiyle hata döner", async () => {
    const hataSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const rpc = vi.fn(async () => ({ data: null, error: { message: "baglanti_koptu" } }));
    const sonuc = await sahipDurumlariniKaydet(sahteAdmin(rpc), "store-1", ISLEM, guncellemeler(100));
    expect(sonuc).toEqual({ durum: "hata", kaydedilen: 0, toplam: 100 });
    expect(hataSpy).toHaveBeenCalled();
    hataSpy.mockRestore();
  });

  it("işlem bulunamadı hatası 404 sonucuna eşlenir", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { message: "FATURA_ISLEMI_BULUNAMADI" } }));
    const sonuc = await sahipDurumlariniKaydet(sahteAdmin(rpc), "store-1", ISLEM, guncellemeler(1));
    expect(sonuc).toEqual({ durum: "bulunamadi" });
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
