"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { Id } from "@convex/_generated/dataModel";
import { api } from "@convex/_generated/api";
import { Loader } from "@/components/ui";
import { cn } from "@/lib/cn";
import { errorText, formatDate } from "@/lib/format";
import { photoTakenAt } from "@/lib/photo-date";
import { prepareGroupPhoto } from "@/lib/prepare-image";

type Photo = { id: Id<"groupImages">; url: string; takenAt: number };

export function GroupPhotoStrip({
  token,
  groupName,
  onMore,
}: {
  token: string;
  groupName: string;
  onMore: () => void;
}) {
  const latest = useQuery(api.images.latest, { token });
  const viewer = useQuery(api.currentUser.viewer);
  const [open, setOpen] = useState<string | null>(null);
  if (latest === undefined) return <Loader compact label="Ładowanie zdjęć" className="mb-8" />;
  if (!latest.ok) return null;
  const photos = latest.photos.slice(0, 3);
  if (photos.length === 0 && !viewer) return null;
  const opened = photos.find((photo) => photo.url === open) ?? null;

  return (
    <div className="mb-8">
      <div className="flex flex-wrap items-start gap-3">
        {viewer ? <AddPhoto groupName={groupName} compact /> : null}
        {photos.map((photo) => (
          <PhotoTile key={photo.id} photo={photo} onOpen={setOpen} compact removable={Boolean(viewer)} />
        ))}
      </div>
      {latest.hasMore ? (
        <button
          type="button"
          onClick={onMore}
          className="mt-3 text-sm font-medium text-pine outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
        >
          Pokaż więcej
        </button>
      ) : null}
      {opened ? <PhotoLightbox photo={opened} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

export function GroupPhotoGallery({ token, groupName }: { token: string; groupName: string }) {
  const list = useQuery(api.images.list, { token });
  const viewer = useQuery(api.currentUser.viewer);
  const reorder = useMutation(api.images.reorder);
  const [open, setOpen] = useState<string | null>(null);
  const [dragId, setDragId] = useState<Id<"groupImages"> | null>(null);
  const [overId, setOverId] = useState<Id<"groupImages"> | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  if (list === undefined) return <Loader label="Ładowanie zdjęć" className="mt-8" />;
  if (!list.ok) return null;
  const photos = list.photos;
  const opened = photos.find((photo) => photo.url === open) ?? null;

  async function place(photoIds: Id<"groupImages">[]) {
    setOrderError(null);
    try {
      await reorder({ name: groupName, photoIds });
    } catch (cause) {
      setOrderError(errorText(cause));
    }
  }

  function move(photoId: Id<"groupImages">, direction: -1 | 1) {
    const ids = photos.map((photo) => photo.id);
    const index = ids.indexOf(photoId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ids.length) return;
    const [item] = ids.splice(index, 1);
    ids.splice(target, 0, item);
    void place(ids);
  }

  function dropOn(targetId: Id<"groupImages">) {
    if (dragId === null || dragId === targetId) return;
    const ids = photos.map((photo) => photo.id).filter((id) => id !== dragId);
    const index = ids.indexOf(targetId);
    if (index < 0) return;
    ids.splice(index, 0, dragId);
    void place(ids);
  }

  return (
    <div>
      {viewer ? <StorageMeter /> : null}
      {photos.length === 0 && !viewer ? (
        <p className="text-sm text-muted">Brak zdjęć tej grupy.</p>
      ) : (
        <div className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4 lg:grid-cols-6">
          {viewer ? <AddPhoto groupName={groupName} tile /> : null}
          {photos.map((photo, index) => (
            <PhotoTile
              key={photo.id}
              photo={photo}
              onOpen={setOpen}
              removable={Boolean(viewer)}
              draggable={Boolean(viewer)}
              dragging={dragId === photo.id}
              dropTarget={overId === photo.id && dragId !== photo.id}
              onDragStart={() => setDragId(photo.id)}
              onDragEnd={() => {
                setDragId(null);
                setOverId(null);
              }}
              onDragOver={() => setOverId(photo.id)}
              onDrop={() => {
                dropOn(photo.id);
                setDragId(null);
                setOverId(null);
              }}
              onMove={viewer ? (direction) => move(photo.id, direction) : undefined}
              canMoveEarlier={index > 0}
              canMoveLater={index < photos.length - 1}
            />
          ))}
        </div>
      )}
      {orderError ? <p className="mt-3 text-sm text-clay">{orderError}</p> : null}
      {opened ? <PhotoLightbox photo={opened} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

function StorageMeter() {
  const usage = useQuery(api.images.usage, {});
  if (usage === undefined) return <Loader compact label="Ładowanie miejsca" className="mb-4" />;
  const used = Math.max(0, usage.usedBytes);
  const limit = usage.limitBytes;
  const left = Math.max(0, limit - used);
  const ratio = limit === 0 ? 1 : Math.min(1, used / limit);
  return (
    <div className="mb-5 max-w-xs" role="meter" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used, limit)} aria-label="Wolne miejsce na zdjęcia">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="font-medium text-ink">Miejsce na zdjęcia</span>
        <span className="text-muted">{left >= limit ? "1 GB" : formatBytes(left, "floor")} wolne</span>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-line">
        <div
          className={cn("h-full rounded-full", ratio > 0.85 ? "bg-clay" : "bg-pine")}
          style={{ width: `${used === 0 ? 0 : Math.max(ratio * 100, 1.5)}%` }}
        />
      </div>
      <p className="mt-1.5 text-[11px] text-muted">{formatBytes(used)} z 1 GB</p>
    </div>
  );
}

function formatBytes(bytes: number, rounding: "round" | "floor" = "round") {
  const steps = [
    { cap: 1024, unit: 1, suffix: "B", digits: 0 },
    { cap: 1024 * 1024, unit: 1024, suffix: "KB", digits: 0 },
    { cap: 1024 * 1024 * 1024, unit: 1024 * 1024, suffix: "MB", digits: 1 },
    { cap: Number.POSITIVE_INFINITY, unit: 1024 * 1024 * 1024, suffix: "GB", digits: 2 },
  ];
  const step = steps.find((item) => bytes < item.cap) ?? steps[steps.length - 1];
  const factor = 10 ** step.digits;
  const scaled = bytes / step.unit;
  const value = rounding === "floor" ? Math.floor(scaled * factor) / factor : scaled;
  const text = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: step.digits }).format(value);
  return `${text} ${step.suffix}`;
}

function PhotoTile({
  photo,
  onOpen,
  removable = false,
  compact = false,
  draggable = false,
  dragging = false,
  dropTarget = false,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  onMove,
  canMoveEarlier = false,
  canMoveLater = false,
}: {
  photo: Photo;
  onOpen: (url: string) => void;
  removable?: boolean;
  compact?: boolean;
  draggable?: boolean;
  dragging?: boolean;
  dropTarget?: boolean;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  onDragOver?: () => void;
  onDrop?: () => void;
  onMove?: (direction: -1 | 1) => void;
  canMoveEarlier?: boolean;
  canMoveLater?: boolean;
}) {
  const label = Number.isFinite(photo.takenAt) ? formatDate(photo.takenAt) : "";
  const stamp = Number.isFinite(photo.takenAt) ? new Date(photo.takenAt).toISOString() : undefined;
  return (
    <figure
      className={cn(compact ? "w-[6.5rem]" : "min-w-0", dragging && "opacity-40")}
      draggable={draggable}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", photo.id);
        onDragStart?.();
      }}
      onDragEnd={onDragEnd}
      onDragOver={(event) => {
        if (!draggable) return;
        event.preventDefault();
        onDragOver?.();
      }}
      onDrop={(event) => {
        if (!draggable) return;
        event.preventDefault();
        onDrop?.();
      }}
    >
      <div className={cn("relative rounded-lg", dropTarget && "ring-2 ring-pine ring-offset-2 ring-offset-paper")}>
        <button
          type="button"
          aria-label={`Powiększ zdjęcie z ${label}`}
          onClick={() => onOpen(photo.url)}
          className={cn(
            "block w-full overflow-hidden rounded-lg border border-line bg-card outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine",
            draggable && "cursor-grab active:cursor-grabbing",
          )}
        >
          <img src={photo.url} alt="" draggable={false} className="aspect-square w-full object-cover" />
        </button>
        {removable ? <RemovePhoto photoId={photo.id} /> : null}
      </div>
      <figcaption className="mt-1.5 flex items-center justify-center gap-1.5 text-[11px] tracking-wide text-muted">
        {onMove ? (
          <MoveButton label="Przesuń w lewo" disabled={!canMoveEarlier} onClick={() => onMove(-1)}>
            ‹
          </MoveButton>
        ) : null}
        {stamp ? <time dateTime={stamp}>{label}</time> : label}
        {onMove ? (
          <MoveButton label="Przesuń w prawo" disabled={!canMoveLater} onClick={() => onMove(1)}>
            ›
          </MoveButton>
        ) : null}
      </figcaption>
    </figure>
  );
}

function MoveButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      draggable={false}
      onMouseDown={(event) => event.stopPropagation()}
      onDragStart={(event) => event.preventDefault()}
      onClick={onClick}
      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-base leading-none text-pine outline-none hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine disabled:text-line"
    >
      {children}
    </button>
  );
}

function AddPhoto({ groupName, compact = false, tile = false }: { groupName: string; compact?: boolean; tile?: boolean }) {
  const generateUploadUrl = useMutation(api.images.generateUploadUrl);
  const add = useMutation(api.images.add);
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);

  async function uploadOne(file: File) {
    const takenAt = await photoTakenAt(file);
    const blob = await prepareGroupPhoto(file);
    const uploadUrl = await generateUploadUrl();
    const response = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": "image/jpeg" },
      body: blob,
    });
    if (!response.ok) throw new Error("Nie udało się wysłać zdjęcia.");
    const body = (await response.json()) as { storageId: Id<"_storage"> };
    await add({ name: groupName, imageId: body.storageId, takenAt });
  }

  async function onFiles(list: FileList | null) {
    const files = list ? [...list] : [];
    if (files.length === 0) return;
    if (files.length > 30) {
      setError("Można dodać najwyżej 30 zdjęć naraz.");
      if (input.current) input.current.value = "";
      return;
    }
    setPending(true);
    setError(null);
    setProgress({ done: 0, total: files.length });
    let failed = 0;
    let message = "";
    for (let index = files.length - 1; index >= 0; index -= 1) {
      try {
        await uploadOne(files[index]);
      } catch (cause) {
        failed += 1;
        message = errorText(cause);
      }
      setProgress({ done: files.length - index, total: files.length });
    }
    if (failed > 0) {
      setError(failed === files.length ? message : `Nie udało się dodać ${failed} z ${files.length}. ${message}`);
    }
    setPending(false);
    if (input.current) input.current.value = "";
  }

  const square = compact || tile;
  const label = pending ? (progress.total > 1 ? `${progress.done}/${progress.total}` : "Wysyłanie…") : tile ? "Dodaj zdjęcia" : "Dodaj";
  return (
    <div className={compact ? "w-[6.5rem]" : undefined}>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="sr-only"
        aria-label="Wybierz zdjęcia"
        onChange={(event) => void onFiles(event.target.files)}
      />
      <button
        type="button"
        disabled={pending}
        onClick={() => input.current?.click()}
        className={cn(
          "flex items-center justify-center rounded-lg border border-dashed border-pine/30 font-medium text-pine outline-none hover:border-pine focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine disabled:opacity-50",
          square ? "aspect-square w-full px-2 text-center text-xs leading-4" : "h-10 px-4 text-sm",
        )}
      >
        {label}
      </button>
      {tile ? <div className="mt-1.5 h-4" aria-hidden /> : null}
      {error ? <p className={cn("text-clay", square ? "mt-1 text-[11px] leading-4" : "text-sm")}>{error}</p> : null}
    </div>
  );
}

function RemovePhoto({ photoId }: { photoId: Id<"groupImages"> }) {
  const remove = useMutation(api.images.remove);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="absolute top-1 right-1">
      <button
        type="button"
        draggable={false}
        disabled={pending}
        onMouseDown={(event) => event.stopPropagation()}
        onDragStart={(event) => event.preventDefault()}
        onClick={async () => {
          setPending(true);
          setError(null);
          try {
            await remove({ photoId });
          } catch (cause) {
            setError(errorText(cause));
            setPending(false);
          }
        }}
        className="min-h-8 min-w-8 rounded-full bg-paper/95 px-2.5 py-1 text-xs font-medium text-clay outline-none hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clay disabled:opacity-50"
      >
        {pending ? "Usuwanie…" : error ? error : "Usuń"}
      </button>
    </div>
  );
}

function PhotoLightbox({ photo, onClose }: { photo: Photo; onClose: () => void }) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  async function download() {
    setDownloading(true);
    setDownloadError(null);
    try {
      await savePhoto(photo);
    } catch (cause) {
      setDownloadError(errorText(cause));
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col bg-ink/80"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Zdjęcie z ${formatDate(photo.takenAt)}`}
    >
      <div
        className="flex shrink-0 items-center justify-end gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => void download()}
          disabled={downloading}
          className="h-11 rounded-full bg-paper px-4 text-sm font-medium text-ink outline-none hover:bg-gold-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper disabled:opacity-60"
        >
          {downloading ? "Pobieranie…" : "Pobierz"}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="h-11 rounded-full bg-paper px-4 text-sm font-medium text-ink outline-none hover:bg-gold-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
        >
          Zamknij
        </button>
      </div>
      {downloadError ? (
        <p className="px-4 pb-2 text-right text-sm text-gold-soft" role="alert" onClick={(event) => event.stopPropagation()}>
          {downloadError}
        </p>
      ) : null}
      <figure className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={(event) => event.stopPropagation()}>
        <img src={photo.url} alt="" className="max-h-full max-w-full rounded-2xl object-contain" />
        <figcaption className="text-sm text-paper">{formatDate(photo.takenAt)}</figcaption>
      </figure>
    </div>
  );
}

async function savePhoto(photo: Photo) {
  const response = await fetch(photo.url);
  if (!response.ok) throw new Error("Nie udało się pobrać zdjęcia.");
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = photoFileName(photo.takenAt);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function photoFileName(takenAt: number) {
  if (!Number.isFinite(takenAt)) return "zdjecie.jpg";
  const date = new Date(takenAt);
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `zdjecie-${date.getUTCFullYear()}-${month}-${day}.jpg`;
}
