import { describe, expect, it } from "vitest";
import { nominatimAdresiniCoz } from "@/lib/konumCozumleme";

describe("GPS adres çözümleme", () => {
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
});
