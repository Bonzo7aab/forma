const EXIF_IFD = 0x8769;
const DATE_ORIGINAL = 0x9003;
const DATE_DIGITIZED = 0x9004;
const DATE_MODIFIED = 0x0132;

export async function photoTakenAt(file: File) {
  const head = new Uint8Array(await file.slice(0, 512 * 1024).arrayBuffer());
  return readPhotoDate(head) ?? localDay(file.lastModified || Date.now());
}

export function readPhotoDate(bytes: Uint8Array) {
  const tiff = findTiff(bytes);
  if (tiff === null) return null;
  return readTiffDate(bytes, tiff);
}

function localDay(timestamp: number) {
  const date = new Date(timestamp);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

function findTiff(bytes: Uint8Array) {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) return jpegExif(bytes);
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return pngExif(bytes);
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return webpExif(bytes);
  return null;
}

function jpegExif(bytes: Uint8Array) {
  let offset = 2;
  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    if (marker === 0xda || marker === 0xd9) return null;
    const size = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (size < 2) return null;
    if (marker === 0xe1 && ascii(bytes, offset + 4, 6) === "Exif\0\0") return offset + 10;
    offset += 2 + size;
  }
  return null;
}

function pngExif(bytes: Uint8Array) {
  let offset = 8;
  while (offset + 8 <= bytes.length) {
    const length = read32(bytes, offset, false);
    const type = ascii(bytes, offset + 4, 4);
    if (type === "eXIf") return offset + 8;
    if (length < 0 || offset + 12 + length > bytes.length) return null;
    offset += 12 + length;
  }
  return null;
}

function webpExif(bytes: Uint8Array) {
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const type = ascii(bytes, offset, 4);
    const size = read32(bytes, offset + 4, true);
    if (type === "EXIF") return offset + 8;
    if (size < 0) return null;
    offset += 8 + size + (size % 2);
  }
  return null;
}

function readTiffDate(bytes: Uint8Array, start: number) {
  if (start + 8 > bytes.length) return null;
  const little = bytes[start] === 0x49 && bytes[start + 1] === 0x49;
  if (!little && !(bytes[start] === 0x4d && bytes[start + 1] === 0x4d)) return null;
  if (read16(bytes, start + 2, little) !== 42) return null;
  const ifd0 = ifdFields(bytes, start, start + read32(bytes, start + 4, little), little);
  if (ifd0 === null) return null;
  const exifOffset = ifd0.get(EXIF_IFD)?.value;
  const nested = exifOffset === undefined ? null : ifdFields(bytes, start, start + exifOffset, little);
  const raw = text(bytes, start, nested?.get(DATE_ORIGINAL))
    ?? text(bytes, start, nested?.get(DATE_DIGITIZED))
    ?? text(bytes, start, ifd0.get(DATE_MODIFIED));
  return raw === null ? null : parseExifDate(raw);
}

function ifdFields(bytes: Uint8Array, tiff: number, ifd: number, little: boolean) {
  if (ifd < tiff || ifd + 2 > bytes.length) return null;
  const count = read16(bytes, ifd, little);
  const fields = new Map<number, { count: number; value: number }>();
  for (let index = 0; index < count; index += 1) {
    const entry = ifd + 2 + index * 12;
    if (entry + 12 > bytes.length) return fields;
    const tag = read16(bytes, entry, little);
    const type = read16(bytes, entry + 2, little);
    const length = read32(bytes, entry + 4, little);
    if (type !== 2 || length <= 0 || length > 64) {
      if (tag === EXIF_IFD) fields.set(tag, { count: length, value: read32(bytes, entry + 8, little) });
      continue;
    }
    const inline = length <= 4;
    fields.set(tag, { count: length, value: inline ? entry + 8 - tiff : read32(bytes, entry + 8, little) });
  }
  return fields;
}

function text(bytes: Uint8Array, tiff: number, field: { count: number; value: number } | undefined) {
  if (field === undefined) return null;
  const start = tiff + field.value;
  if (start < 0 || start + field.count > bytes.length) return null;
  const value = ascii(bytes, start, field.count).replaceAll("\0", "").trim();
  return value.length > 0 ? value : null;
}

function parseExifDate(value: string) {
  const match = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(value);
  if (match === null) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const time = Date.UTC(year, month - 1, day, hour, minute, second);
  const date = new Date(time);
  if (year < 1970 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return time;
}

function read16(bytes: Uint8Array, offset: number, little: boolean) {
  if (offset + 2 > bytes.length) return -1;
  return little ? bytes[offset] | (bytes[offset + 1] << 8) : (bytes[offset] << 8) | bytes[offset + 1];
}

function read32(bytes: Uint8Array, offset: number, little: boolean) {
  if (offset + 4 > bytes.length) return -1;
  const value = little
    ? bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)
    : (bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
  return value >>> 0;
}

function ascii(bytes: Uint8Array, offset: number, length: number) {
  if (offset < 0 || length < 0 || offset + length > bytes.length) return "";
  let value = "";
  for (let index = 0; index < length; index += 1) value += String.fromCharCode(bytes[offset + index]);
  return value;
}
