export function imageBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob?.type === type && blob.size) resolve(blob);
        else reject(new Error("Image encoding unavailable."));
      },
      type,
      quality,
    );
  });
}

export function videoFormats() {
  if (
    typeof globalThis.MediaRecorder?.isTypeSupported !== "function" ||
    !HTMLCanvasElement.prototype.captureStream
  )
    return [];
  return ["video/webm", "video/mp4"].filter((type) =>
    MediaRecorder.isTypeSupported(type),
  );
}

interface VideoOptions {
  type: string;
  seconds: number;
  fps: number;
  bitrate: number;
  signal: AbortSignal;
  size?: { width: number; height: number };
  stop?: HTMLButtonElement;
}

export async function recordVideo(
  source: HTMLCanvasElement,
  options: VideoOptions,
) {
  const { signal, fps, type, size = source, stop } = options;
  signal.throwIfAborted();
  // A separate surface also supplies frames for static / noLoop sketches.
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Canvas unavailable.");
  // For scaled previews, capture each draw. A second FPS timer can skip frames
  // when it drifts out of sync with the drawing interval.
  const stream = options.size
    ? canvas.captureStream()
    : canvas.captureStream(fps);
  const listeners = new AbortController();
  let timer: number | undefined;
  let frames: number | undefined;
  try {
    const recorder = new MediaRecorder(stream, {
      mimeType: type,
      videoBitsPerSecond: options.bitrate,
    });
    const chunks: Blob[] = [];
    await new Promise<void>((resolve, reject) => {
      const finish = () => {
        if (recorder.state === "recording") recorder.stop();
      };
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onerror = () => reject(new Error("Video encoding failed."));
      recorder.onstop = () => resolve();
      signal.addEventListener(
        "abort",
        () => {
          finish();
          reject(signal.reason);
        },
        { signal: listeners.signal },
      );
      stop?.addEventListener("click", finish, { signal: listeners.signal });
      const draw = () => {
        try {
          context.clearRect(0, 0, canvas.width, canvas.height);
          context.drawImage(source, 0, 0, canvas.width, canvas.height);
        } catch (error) {
          finish();
          reject(error);
        }
      };
      recorder.start();
      draw();
      frames = window.setInterval(draw, 1000 / fps);
      timer = window.setTimeout(finish, options.seconds * 1000);
    });
    signal.throwIfAborted();
    if (!chunks.length) throw new Error("No video frames recorded.");
    return new Blob(chunks, { type });
  } finally {
    clearInterval(frames);
    clearTimeout(timer);
    listeners.abort();
    for (const track of stream.getTracks()) track.stop();
  }
}

// Limit the worst-case encoded buffer while keeping the native pixel dimensions.
export function gifSeconds(width: number, height: number) {
  return Math.min(5, Math.floor(120_000_000 / (width * height * 10)));
}

export async function recordGif(
  source: HTMLCanvasElement,
  seconds: number,
  signal: AbortSignal,
  status: HTMLElement,
) {
  const { width, height } = source;
  const frames = seconds * 10;
  if (
    !Number.isInteger(seconds) ||
    seconds < 1 ||
    seconds > gifSeconds(width, height)
  )
    throw new Error("GIF too large. Choose a shorter duration or video.");
  // WebGL needs a separate surface for getImageData. Reuse it across frames.
  const context =
    source.getContext("2d") ??
    Object.assign(document.createElement("canvas"), {
      width,
      height,
    }).getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("GIF capture unavailable.");
  const worker = new Worker(new URL("./gif.worker.js", import.meta.url), {
    type: "module",
  });
  let timer: number | undefined;
  try {
    return await new Promise<Blob>((resolve, reject) => {
      let index = 0;
      let started = 0;
      const frame = () => {
        try {
          started = performance.now();
          if (context.canvas !== source) {
            context.clearRect(0, 0, width, height);
            context.drawImage(source, 0, 0);
          }
          const image = context.getImageData(0, 0, width, height);
          if (index % 10 === 0)
            status.textContent = `Recording GIF · ${index / 10 + 1} / ${seconds}s`;
          index++;
          worker.postMessage({ image, last: index === frames }, [
            image.data.buffer,
          ]);
        } catch (error) {
          reject(error);
        }
      };
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      });
      worker.onerror = () => reject(new Error("GIF encoding failed."));
      worker.onmessage = ({ data }) => {
        if (data) resolve(data);
        else
          timer = window.setTimeout(
            frame,
            Math.max(0, 100 - (performance.now() - started)),
          );
      };
      frame();
    });
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}

export function download(blob: Blob, filename: string) {
  const link = document.createElement("a");
  link.download = filename;
  link.href = URL.createObjectURL(blob);
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
