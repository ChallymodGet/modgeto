"use client";

/**
 * Private files on a Request (D-018, D-061): Brief uploads, clarification
 * attachments and proof of payment. Each shows its name and size. A file that
 * passed the virus scan is a real download link; one waiting for the scan says
 * Processing; a blocked one says it isn't available. The screen provides the
 * summaries once, through `FilesProvider`.
 */
import { Clock, Download, FileText } from "lucide-react";
import { type ReactNode, createContext, useContext } from "react";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FileSummary } from "@/types";

const FilesContext = createContext<Record<string, FileSummary>>({});

export function FilesProvider({
  files,
  children,
}: {
  files: Record<string, FileSummary>;
  children: ReactNode;
}) {
  return <FilesContext.Provider value={files}>{children}</FilesContext.Provider>;
}

/** The download address for a private file; the server checks who may have it. */
export const fileDownloadHref = (assetId: string) => `/api/files/${assetId}`;

/** Why a file can't be downloaded. Only its uploader is told the reason (D-062). */
const UNAVAILABLE: Record<NonNullable<FileSummary["blockedBecause"]> | "UNKNOWN", string> = {
  VIRUS: "Not available. It didn't pass the virus check.",
  UNSCANNABLE:
    "Not available. It couldn't be checked. Remove any password before you share it again.",
  OTHER: "Not available. It didn't upload correctly.",
  UNKNOWN: "Not available",
};

function FileItem({ assetId }: { assetId: string }) {
  const file = useContext(FilesContext)[assetId];
  const name = file?.name ?? "Uploaded file";
  const size = file && file.sizeBytes > 0 ? formatFileSize(file.sizeBytes) : null;
  const meta = (text: string | null) =>
    text && <span className="text-caption text-foreground-muted"> · {text}</span>;

  if (file?.status === "READY") {
    return (
      <a
        href={fileDownloadHref(assetId)}
        className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-sm text-body-sm font-medium text-primary-text underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-focus sm:min-h-0"
      >
        <Download aria-hidden="true" className="size-4 shrink-0" />
        <span className="min-w-0 break-words">
          Download {name}
          {meta(size)}
        </span>
      </a>
    );
  }
  return (
    <span className="inline-flex max-w-full items-center gap-2 text-body-sm text-foreground">
      {file?.status === "PROCESSING" ? (
        <Clock aria-hidden="true" className="size-4 shrink-0 text-foreground-muted" />
      ) : (
        <FileText aria-hidden="true" className="size-4 shrink-0 text-foreground-muted" />
      )}
      <span className="min-w-0 break-words">
        {name}
        {meta(size)}
        {meta(
          file?.status === "PROCESSING"
            ? "Processing. It can be downloaded once it's been checked."
            : file?.status === "UNAVAILABLE"
              ? UNAVAILABLE[file.blockedBecause ?? "UNKNOWN"]
              : null,
        )}
      </span>
    </span>
  );
}

export function FileList({ ids, className }: { ids: readonly string[]; className?: string }) {
  if (ids.length === 0) return null;
  return (
    <ul className={cn("flex flex-col gap-1", className)}>
      {ids.map((id) => (
        <li key={id} className="min-w-0">
          <FileItem assetId={id} />
        </li>
      ))}
    </ul>
  );
}
