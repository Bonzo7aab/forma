import type { Metadata } from "next";
import { ConvexHttpClient } from "convex/browser";
import { notFound } from "next/navigation";
import { api } from "@convex/_generated/api";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

const codePattern = /^[a-zA-Z2-9]{8}$/;

function convex() {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) throw new Error("Brak NEXT_PUBLIC_CONVEX_URL. Uruchom npx convex dev w katalogu projektu.");
  return new ConvexHttpClient(url);
}

async function loadPhoto(code: string) {
  if (!codePattern.test(code)) return null;
  return await convex().query(api.images.shared, { code });
}

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  const photo = await loadPhoto(code);
  const title = photo ? `Zdjęcie z ${formatDate(photo.takenAt)}` : "Zdjęcie";
  return {
    title,
    robots: { index: false, follow: false },
    openGraph: photo
      ? {
          title,
          images: [{ url: photo.url }],
        }
      : undefined,
  };
}

export default async function SharedPhotoPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const photo = await loadPhoto(code);
  if (!photo) notFound();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-scrim px-4 py-10 text-foam">
      <img src={photo.url} alt="" className="max-h-[86vh] max-w-full object-contain" />
      <p className="mt-4 text-sm text-foam/75">{formatDate(photo.takenAt)}</p>
    </main>
  );
}
