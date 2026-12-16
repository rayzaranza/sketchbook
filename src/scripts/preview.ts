import { imageBlob, recordVideo, videoFormats } from "./media.ts";

export function previewSize(width: number, height: number) {
  const scale = Math.min(1, 640 / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export async function capturePreview(
  source: HTMLCanvasElement,
  slug: string,
  signal: AbortSignal,
  status: HTMLElement,
  cancel: HTMLButtonElement,
) {
  status.textContent = "Processing poster…";
  const size = previewSize(source.width, source.height);
  const canvas = Object.assign(document.createElement("canvas"), size);
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas unavailable.");
  ctx.drawImage(source, 0, 0, size.width, size.height);
  const poster = await imageBlob(canvas, "image/webp", 0.8);
  signal.throwIfAborted();
  const form = new FormData();
  form.set("slug", slug);
  form.set("poster", poster, "poster.webp");
  const type = videoFormats()[0];
  if (type && isLooping()) {
    status.textContent = "Recording preview · 3s";
    try {
      const clip = await recordVideo(source, {
        size,
        signal,
        type,
        seconds: 3,
        fps: 24,
        bitrate: 560000,
      });
      form.set("video", clip, "preview");
    } catch {
      signal.throwIfAborted();
      // Unsupported encoders can fail even after a positive feature check.
    }
  }
  signal.throwIfAborted();
  cancel.hidden = true;
  status.textContent = "Saving preview…";
  const response = await fetch("/__sketchbook/preview", {
    method: "POST",
    body: form,
    signal,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Preview failed.");
  status.textContent = result.animated
    ? "Animated preview updated."
    : "Static preview updated.";
}
