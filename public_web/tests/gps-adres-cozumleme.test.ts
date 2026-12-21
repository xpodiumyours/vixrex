import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, OPTIONS } from "@/app/api/location/reverse-geocode/route";
import { nominatimAdresiniCoz } from "@/lib/konumCozumleme";

describe("GPS adres çözümleme", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("Nominatim yanıtını Flutter ile aynı il, ilçe ve açık adres alanlarına çevirir", () => {
    expect(
      nominatimAdresiniCoz({
        display_name: "Caferağa Mahallesi, Moda Caddesi, Kadıköy, İstanbul, Türkiye",
        address: {
          road: "Moda Caddesi",
          suburb: "Caferağa Mahallesi",
          town: "Kadıköy",
          city: "İstanbul",
        },
      }),
    ).toEqual({
      provinceName: "İstanbul",
      districtName: "Kadıköy",
      address: "Caferağa Mahallesi, Moda Caddesi, Kadıköy, İstanbul",
    });
  });

  it("Kütahya/Merkez yanıtını 81 il listesindeki gerçek il ve ilçe adlarıyla eşler", () => {
    expect(
      nominatimAdresiniCoz({
        display_name: "Cumhuriyet Mahallesi, Porselen Caddesi, Merkez, Kütahya, Türkiye",
        address: {
          road: "Porselen Caddesi",
          suburb: "Cumhuriyet Mahallesi",
          town: "Merkez",
          city: "Kütahya",
        },
      }),
    ).toEqual({
      provinceName: "Kütahya",
      districtName: "Merkez",
      address: "Cumhuriyet Mahallesi, Porselen Caddesi, Merkez, Kütahya",
    });
  });

  it("reverse-geocode vekil ucu Flutter kökenleri için konum JSON yapısını ve CORS başlığını döner", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          display_name: "Osmanağa Mahallesi, Altıyol Meydanı, Kadıköy, İstanbul, Türkiye",
          address: {
            road: "Altıyol Meydanı",
            suburb: "Osmanağa Mahallesi",
            town: "Kadıköy",
            city: "İstanbul",
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ) as never;

    const req = new NextRequest(
      "https://vixrex.com/api/location/reverse-geocode?lat=40.990500&lng=29.029200",
      { headers: { origin: "https://app.vixrex.app" } },
    );
    const res = await GET(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://app.vixrex.app");
    await expect(res.json()).resolves.toEqual({
      konum: {
        provinceName: "İstanbul",
        districtName: "Kadıköy",
        address: "Osmanağa Mahallesi, Altıyol Meydanı, Kadıköy, İstanbul",
      },
      attribution: "© OpenStreetMap contributors",
    });

    const preflight = OPTIONS(
      new NextRequest("https://vixrex.com/api/location/reverse-geocode", {
        method: "OPTIONS",
        headers: { origin: "https://evil.example.com" },
      }),
    );
    expect(preflight.status).toBe(403);
  });
});
