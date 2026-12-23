"use client";

/**
 * A Creative's public image: Service cover, work sample, profile image or Brief
 * visual example (Phase 10a, D-060). With real accounts the file uploads
 * straight to storage and the server checks it before it can be used; with
 * the fixtures it stays a local preview.
 */
import { ImagePlus, LoaderCircle } from "lucide-react";
import { useId, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { useRealData } from "@/features/data/data-mode";
import type { StoredImage } from "@/lib/domain";
import { MAX_FILE_BYTES, type PublicImageKind, isPublicImageType } from "@/lib/files/rules";
import { cn } from "@/lib/utils";
import { finishImageUploadAction, startImageUploadAction } from "./image-actions";

const NOT_AN_IMAGE = "Choose a JPG, PNG, WebP or GIF image.";
const FAILED = "Couldn't upload the image. Check your connection and try again.";
/** Fixture previews live in the browser's storage, so they stay small. */
const PREVIEW_BYTES = 2 * 1024 * 1024;

/** Uploads one image and returns it once the server has checked it. */
async function uploadImage(
  kind: PublicImageKind,
  file: File,
): Promise<{ ok: true; image: StoredImage } | { ok: false; message: string }> {
  const started = await startImageUploadAction({
    kind,
    type: file.type,
    size: file.size,
    filename: file.name,
  });
  if (!started.ok) return started;
  try {
    const put = await fetch(started.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file,
    });
    if (!put.ok) return { ok: false, message: FAILED };
  } catch {
    return { ok: false, message: FAILED };
  }
  return finishImageUploadAction({ assetId: started.assetId });
}

function previewImage(file: File): Promise<StoredImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({ assetId: `local-${crypto.randomUUID()}`, url: String(reader.result) });
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function ImageField({
  kind,
  value,
  onChange,
  label,
  description,
  shape = "wide",
  optional = true,
}: {
  kind: PublicImageKind;
  value: StoredImage | null;
  onChange: (image: StoredImage | null) => void;
  label: string;
  description?: string;
  /** Wide for covers and samples; round for a profile image. */
  shape?: "wide" | "round";
  optional?: boolean;
}) {
  const id = useId();
  const real = useRealData();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const src = value?.url || null;

  async function choose(file: File) {
    if (!isPublicImageType(file.type)) return setError(NOT_AN_IMAGE);
    const limit = real ? MAX_FILE_BYTES : PREVIEW_BYTES;
    if (file.size > limit) {
      return setError(
        real ? "Images can be up to 25 MB. Choose a smaller one." : "Choose an image under 2 MB.",
      );
    }
    setError(null);
    setBusy(true);
    try {
      if (!real) return onChange(await previewImage(file));
      const result = await uploadImage(kind, file);
      if (result.ok) onChange(result.image);
      else setError(result.message);
    } catch {
      setError(FAILED);
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormField label={label} optional={optional} description={description} error={error}>
      <div
        className={cn(
          "flex flex-col gap-3 sm:flex-row sm:items-center",
          shape === "round" && "flex-row items-center",
        )}
      >
        <div
          className={cn(
            "relative flex shrink-0 items-center justify-center overflow-hidden bg-surface-subtle",
            shape === "wide" ? "aspect-[16/10] w-full rounded-lg sm:w-56" : "size-20 rounded-full",
          )}
        >
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element -- served as uploaded from the file host (D-060)
            <img src={src} alt={`${label} preview`} className="size-full object-cover" />
          ) : (
            <ImagePlus aria-hidden="true" className="size-8 text-foreground-disabled" />
          )}
          {busy && (
            <span className="absolute inset-0 flex items-center justify-center bg-surface/80">
              <LoaderCircle
                aria-hidden="true"
                className="size-6 animate-spin text-primary motion-reduce:animate-none"
              />
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor={id}
            aria-disabled={busy || undefined}
            className={cn(
              buttonVariants({ variant: "secondary", size: "sm" }),
              "cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
              busy && "pointer-events-none opacity-50",
            )}
          >
            {value ? "Replace image" : "Choose image"}
            <input
              id={id}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              aria-label={`${value ? "Replace" : "Choose"} ${label.toLowerCase()}`}
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void choose(file);
              }}
            />
          </label>
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              aria-label={`Remove ${label.toLowerCase()}`}
              onClick={() => onChange(null)}
            >
              Remove image
            </Button>
          )}
          <span role="status" className="text-body-sm text-foreground-secondary">
            {busy ? "Uploading…" : ""}
          </span>
        </div>
      </div>
    </FormField>
  );
}
