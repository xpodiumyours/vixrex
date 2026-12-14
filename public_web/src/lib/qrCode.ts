import "server-only";
import QRCode from "qrcode";

export async function qrSvgDataUriUret(url: string): Promise<string | null> {
  if (!url || typeof url !== "string") return null;

  const trimmed = url.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  try {
    const svg = await QRCode.toString(parsed.toString(), {
      type: "svg",
      width: 200,
      margin: 1,
      errorCorrectionLevel: "M",
    });
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  } catch {
    return null;
  }
}
