"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";
import { useMutation, useQuery } from "convex/react";
import type { Id } from "@convex/_generated/dataModel";
import { api } from "@convex/_generated/api";
import { Loader } from "@/components/ui";
import { cn } from "@/lib/cn";
import { errorText, formatDate } from "@/lib/format";
import { publicOrigin } from "@/lib/site";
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
  const photos = latest.photos;
  if (photos.length === 0 && latest.remaining === 0 && !viewer) return null;
  const opened = photos.find((photo) => photo.url === open) ?? null;

  return (
    <div className="mb-8">
      <div className="flex flex-wrap items-start gap-3">
        {viewer ? <AddPhoto groupName={groupName} compact /> : null}
        {photos.map((photo, index) => (
          <PhotoTile
            key={photo.id}
            photo={photo}
            onOpen={setOpen}
            compact
            removable={Boolean(viewer)}
            className={index >= 2 ? "hidden sm:block" : undefined}
          />
        ))}
        {mobileMore(photos.length, latest.remaining) > 0 ? (
          <div className="w-[6.5rem] shrink-0 sm:hidden">
            <MorePhotos count={mobileMore(photos.length, latest.remaining)} onMore={onMore} />
          </div>
        ) : null}
        {latest.remaining > 0 ? (
          <div className="hidden w-[6.5rem] shrink-0 sm:block">
            <MorePhotos count={latest.remaining} onMore={onMore} />
          </div>
        ) : null}
      </div>
      {opened ? <PhotoLightbox token={token} photo={opened} onClose={() => setOpen(null)} /> : null}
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
      {opened ? <PhotoLightbox token={token} photo={opened} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

function mobileMore(shown: number, remaining: number) {
  return remaining + Math.max(0, shown - 2);
}

function MorePhotos({ count, onMore }: { count: number; onMore: () => void }) {
  return (
    <button
      type="button"
      onClick={onMore}
      aria-label={`Pokaż więcej, jeszcze ${count} ${pluralPhotos(count)}`}
      className="group flex aspect-square w-[6.5rem] flex-col items-center justify-center gap-1 rounded-lg border border-line bg-card px-2 text-center outline-none transition-colors hover:border-pine hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
    >
      <span className="font-serif text-[1.65rem] leading-none tracking-tight text-ink">+{count}</span>
      <span className="text-[11px] leading-tight text-muted group-hover:text-ink">Pokaż więcej</span>
    </button>
  );
}

function pluralPhotos(count: number) {
  if (count === 1) return "zdjęcie";
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "zdjęcia";
  return "zdjęć";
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
  className,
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
  className?: string;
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
      className={cn(compact ? "w-[6.5rem]" : "min-w-0", dragging && "opacity-40", className)}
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
      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-base leading-none text-pine-text outline-none hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine disabled:text-line"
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
          "flex items-center justify-center rounded-lg border border-dashed border-pine/30 font-medium text-pine-text outline-none hover:border-pine focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine disabled:opacity-50",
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

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const TAP_ZOOM = 2.75;

function PhotoLightbox({ token, photo, onClose }: { token: string; photo: Photo; onClose: () => void }) {
  const shareLink = useMutation(api.images.share);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [shareFailed, setShareFailed] = useState(false);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [live, setLive] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; scale: number } | null>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const moved = useRef(false);
  const startedOnImage = useRef(false);
  const keepOpen = useRef(false);
  const view = useRef({ scale: 1, x: 0, y: 0 });

  useEffect(() => {
    view.current = { scale, x: offset.x, y: offset.y };
  }, [offset.x, offset.y, scale]);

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

  function clampOffset(nextScale: number, x: number, y: number) {
    const node = stage.current;
    if (!node || nextScale <= MIN_ZOOM) return { x: 0, y: 0 };
    const maxX = (node.clientWidth * (nextScale - 1)) / 2;
    const maxY = (node.clientHeight * (nextScale - 1)) / 2;
    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
  }

  function applyZoom(nextScale: number, originX: number, originY: number) {
    const node = stage.current;
    if (!node) return;
    const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextScale));
    if (clamped <= MIN_ZOOM) {
      view.current = { scale: MIN_ZOOM, x: 0, y: 0 };
      setScale(MIN_ZOOM);
      setOffset({ x: 0, y: 0 });
      return;
    }
    const rect = node.getBoundingClientRect();
    const localX = originX - (rect.left + rect.width / 2);
    const localY = originY - (rect.top + rect.height / 2);
    const ratio = clamped / view.current.scale;
    const next = clampOffset(
      clamped,
      localX - (localX - view.current.x) * ratio,
      localY - (localY - view.current.y) * ratio,
    );
    view.current = { scale: clamped, x: next.x, y: next.y };
    setScale(clamped);
    setOffset(next);
  }

  function onImage(target: EventTarget | null) {
    return Boolean(frame.current && target instanceof Node && frame.current.contains(target));
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (pointers.current.size === 0) {
      startedOnImage.current = onImage(event.target);
      keepOpen.current = startedOnImage.current;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    moved.current = false;
    setLive(true);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), scale: view.current.scale };
      drag.current = null;
      return;
    }
    if (view.current.scale > MIN_ZOOM) {
      drag.current = { x: event.clientX, y: event.clientY, ox: view.current.x, oy: view.current.y };
    }
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (Math.abs(distance - pinch.current.distance) > 2) moved.current = true;
      applyZoom(pinch.current.scale * (distance / Math.max(1, pinch.current.distance)), (a.x + b.x) / 2, (a.y + b.y) / 2);
      return;
    }
    if (!drag.current || view.current.scale <= MIN_ZOOM) return;
    const dx = event.clientX - drag.current.x;
    const dy = event.clientY - drag.current.y;
    if (Math.hypot(dx, dy) > 3) moved.current = true;
    const next = clampOffset(view.current.scale, drag.current.ox + dx, drag.current.oy + dy);
    view.current = { ...view.current, x: next.x, y: next.y };
    setOffset(next);
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) {
      const wasDragging = moved.current;
      const hitImage = startedOnImage.current;
      drag.current = null;
      startedOnImage.current = false;
      setLive(false);
      if (!wasDragging && hitImage) {
        if (view.current.scale > MIN_ZOOM) applyZoom(MIN_ZOOM, event.clientX, event.clientY);
        else applyZoom(TAP_ZOOM, event.clientX, event.clientY);
      }
    } else if (pointers.current.size === 1 && view.current.scale > MIN_ZOOM) {
      const point = [...pointers.current.values()][0];
      drag.current = { x: point.x, y: point.y, ox: view.current.x, oy: view.current.y };
    }
  }

  function onWheel(event: ReactWheelEvent<HTMLDivElement>) {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
    applyZoom(view.current.scale * factor, event.clientX, event.clientY);
  }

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

  async function share() {
    setSharing(true);
    setShareNote(null);
    setShareFailed(false);
    try {
      const code = await shareLink({ token, photoId: photo.id });
      const url = `${publicOrigin()}/z/${code}`;
      const title = `Zdjęcie z ${formatDate(photo.takenAt)}`;
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({ title, url });
          return;
        } catch (cause) {
          if (cause instanceof DOMException && cause.name === "AbortError") return;
        }
      }
      try {
        await navigator.clipboard.writeText(url);
        setShareNote("Link skopiowany");
      } catch {
        setShareNote(url);
      }
    } catch (cause) {
      setShareFailed(true);
      setShareNote(errorText(cause));
    } finally {
      setSharing(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[80] bg-scrim/88"
      onClick={() => {
        if (keepOpen.current) {
          keepOpen.current = false;
          return;
        }
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Zdjęcie z ${formatDate(photo.takenAt)}`}
    >
      <div
        ref={stage}
        className={cn(
          "absolute inset-0 touch-none overflow-hidden",
          scale > MIN_ZOOM ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in",
        )}
        onClick={(event) => {
          if (keepOpen.current || onImage(event.target)) event.stopPropagation();
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
      >
        <div
          ref={frame}
          className="absolute top-1/2 left-1/2 will-change-transform"
          style={{
            transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
            transition: live ? "none" : "transform 180ms ease-out",
          }}
          onClick={(event) => event.stopPropagation()}
        >
          <img
            src={photo.url}
            alt=""
            draggable={false}
            className="block max-h-[min(86vh,54rem)] max-w-[min(92vw,54rem)] select-none object-contain"
          />
        </div>
      </div>
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 px-4 pt-10 pb-[max(1rem,env(safe-area-inset-bottom))]"
        style={{ background: "linear-gradient(to top, rgba(28,25,21,0.78), transparent)" }}
      >
        <div className="pointer-events-auto flex flex-col items-start gap-2" onClick={(event) => event.stopPropagation()}>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void download()}
              disabled={downloading}
              aria-label={downloading ? "Pobieranie zdjęcia" : "Pobierz zdjęcie"}
              className="inline-flex h-12 items-center gap-2.5 rounded-full border border-white/12 bg-[#f7f3ea]/95 px-4 text-sm font-medium tracking-wide text-[#1c1915] shadow-[0_12px_30px_rgba(0,0,0,0.32)] outline-none backdrop-blur-md transition-[background-color,transform] hover:bg-[#efe8dc] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f7f3ea] disabled:opacity-60"
            >
              <DownloadIcon />
              <span>{downloading ? "Pobieranie…" : "Pobierz"}</span>
            </button>
            <button
              type="button"
              onClick={() => void share()}
              disabled={sharing}
              aria-label={sharing ? "Tworzenie linku" : "Udostępnij zdjęcie"}
              className="inline-flex h-12 items-center gap-2.5 rounded-full border border-white/25 bg-white/10 px-4 text-sm font-medium tracking-wide text-foam shadow-[0_12px_30px_rgba(0,0,0,0.32)] outline-none backdrop-blur-md transition-[background-color,transform] hover:bg-white/20 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f7f3ea] disabled:opacity-60"
            >
              <ShareIcon />
              <span>{sharing ? "Link…" : "Udostępnij"}</span>
            </button>
          </div>
          {downloadError ? (
            <p className="max-w-[16rem] text-xs leading-4 text-gold-bright" role="alert">
              {downloadError}
            </p>
          ) : null}
          {shareNote ? (
            <p className={cn("max-w-[16rem] text-xs leading-4 break-all", shareFailed ? "text-gold-bright" : "text-foam/80")} role={shareFailed ? "alert" : "status"}>
              {shareNote}
            </p>
          ) : null}
        </div>
        <p className="pointer-events-none pb-3.5 text-sm text-foam/75">{formatDate(photo.takenAt)}</p>
      </div>
    </div>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <path d="M10 3.5v8.5" strokeLinecap="round" />
      <path d="M7 6.5 10 3.5 13 6.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5.5 9.5V15a1.5 1.5 0 0 0 1.5 1.5h6A1.5 1.5 0 0 0 14.5 15V9.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <path d="M10 3.5v9" strokeLinecap="round" />
      <path d="M6.5 9.5 10 13l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 15.5h12" strokeLinecap="round" />
    </svg>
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
