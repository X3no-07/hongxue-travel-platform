// Shared client helpers: WGS84 → GCJ02 conversion, EXIF reading, and
// photo transcoding for upload.

export interface GcjCoord {
  lat: number;
  lng: number;
}

// Standard WGS84 → GCJ02 shift (the same algorithm Amap expects).
const PI = Math.PI;
const A = 6378245.0;
const EE = 0.00669342162296594323;

function transformLat(x: number, y: number): number {
  let ret =
    -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0) / 3.0;
  ret += ((160.0 * Math.sin((y / 12.0) * PI) + 320 * Math.sin((y * PI) / 30.0)) * 2.0) / 3.0;
  return ret;
}

function transformLng(x: number, y: number): number {
  let ret =
    300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0) / 3.0;
  ret += ((150.0 * Math.sin((x / 12.0) * PI) + 300.0 * Math.sin((x / 30.0) * PI)) * 2.0) / 3.0;
  return ret;
}

function outOfChina(lat: number, lng: number): boolean {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271;
}

export function wgs84ToGcj02(lat: number, lng: number): GcjCoord {
  if (outOfChina(lat, lng)) return { lat, lng };
  let dLat = transformLat(lng - 105.0, lat - 35.0);
  let dLng = transformLng(lng - 105.0, lat - 35.0);
  const radLat = (lat / 180.0) * PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((A * (1 - EE)) / (magic * sqrtMagic)) * PI);
  dLng = (dLng * 180.0) / ((A / sqrtMagic) * Math.cos(radLat) * PI);
  return { lat: lat + dLat, lng: lng + dLng };
}

export interface PhotoMeta {
  takenAt: string | null; // YYYY-MM-DDTHH:mm, camera-local
  wgsLat: number | null;
  wgsLng: number | null;
  altitude: number | null;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function dateToLocalInput(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export async function readPhotoMeta(file: File): Promise<PhotoMeta> {
  const meta: PhotoMeta = { takenAt: null, wgsLat: null, wgsLng: null, altitude: null };
  try {
    const exifr = (await import("exifr")).default;
    const data: Record<string, unknown> | undefined = await exifr.parse(file, {
      gps: true,
      exif: true,
    });
    if (!data) return meta;
    const lat = data["latitude"];
    const lng = data["longitude"];
    if (typeof lat === "number" && typeof lng === "number") {
      meta.wgsLat = lat;
      meta.wgsLng = lng;
    }
    const alt = data["GPSAltitude"];
    if (typeof alt === "number") meta.altitude = Math.round(alt);
    const dto = data["DateTimeOriginal"] ?? data["CreateDate"];
    if (dto instanceof Date && !Number.isNaN(dto.getTime())) {
      meta.takenAt = dateToLocalInput(dto);
    }
  } catch {
    // No readable EXIF: the photo still uploads, just without metadata.
  }
  return meta;
}

// Re-encode to JPEG (max 2048px on the long edge) so any phone photo format
// displays in the journal, and upload size stays bounded.
export async function transcodeToJpeg(
  file: File,
): Promise<{ dataBase64: string; mimeType: "image/jpeg" }> {
  const bitmap = await createImageBitmap(file);
  const maxEdge = 2048;
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const cx = canvas.getContext("2d");
  if (!cx) throw new Error("这张照片处理不了");
  cx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85),
  );
  if (!blob) throw new Error("这张照片处理不了");
  const { bytesToBase64 } = await import("@hatch/space-sdk/client");
  const buf = new Uint8Array(await blob.arrayBuffer());
  return { dataBase64: bytesToBase64(buf), mimeType: "image/jpeg" };
}

export function formatDateRange(start: string, end: string): string {
  const fmt = (s: string) => {
    const [y, m, d] = s.split("-");
    return `${y} 年 ${Number(m)} 月 ${Number(d)} 日`;
  };
  if (start.slice(0, 4) === end.slice(0, 4)) {
    const [, m, d] = end.split("-");
    return `${fmt(start)} – ${Number(m)} 月 ${Number(d)} 日`;
  }
  return `${fmt(start)} – ${fmt(end)}`;
}

export function formatDayTitle(date: string): string {
  const [, m, d] = date.split("-");
  return `${Number(m)} 月 ${Number(d)} 日`;
}
