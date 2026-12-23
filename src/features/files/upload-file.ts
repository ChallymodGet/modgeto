"use client";

/**
 * The browser side of a private upload (Phase 10b, D-061): ask the server for
 * a link, send the file straight to storage with progress, then let the
 * server check it. Plugs into `FileUploader` as its `upload` function.
 */
import { type UploadFn, UploadRefused } from "@/components/brief/file-uploader";
import type { PrivateFileKind } from "@/lib/files/rules";
import { finishFileUploadAction, startFileUploadAction } from "./file-actions";

function put(url: string, file: File, onProgress: (percent: number) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", file.type);
    // The last few percent wait for the server's check.
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.min(95, Math.round((e.loaded / e.total) * 95)));
    };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    xhr.onabort = () => resolve(false);
    xhr.send(file);
  });
}

export function privateUpload(kind: PrivateFileKind): UploadFn {
  return async (file, onProgress) => {
    const started = await startFileUploadAction({
      kind,
      type: file.type,
      size: file.size,
      filename: file.name,
    });
    if (!started.ok) throw new UploadRefused(started.message);
    if (!(await put(started.uploadUrl, file, onProgress))) {
      throw new Error("Upload failed");
    }
    const finished = await finishFileUploadAction({ assetId: started.assetId });
    if (!finished.ok) throw new UploadRefused(finished.message);
    onProgress(100);
    return finished.file;
  };
}
