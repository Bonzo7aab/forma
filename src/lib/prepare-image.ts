const MAX_EDGE = 1600;
const MAX_BYTES = 3 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function prepareGroupPhoto(file: File) {
  if (!TYPES.has(file.type)) {
    throw new Error("Wybierz plik JPEG, PNG albo WebP.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Nie udało się przygotować zdjęcia.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let quality = 0.85;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= MAX_BYTES) return blob;
      quality -= 0.15;
    }
    throw new Error("Zdjęcie jest za duże nawet po zmniejszeniu.");
  } finally {
    bitmap.close();
  }
}
