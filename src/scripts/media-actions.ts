import {
  download,
  gifSeconds,
  imageBlob,
  recordGif,
  recordVideo,
  videoFormats,
} from "./media";

export function initMedia(canvas: HTMLCanvasElement, slug: string) {
  const dialog = document.querySelector<HTMLDialogElement>("#export-options");
  const form = dialog?.querySelector("form");
  const launch = document.querySelector<HTMLButtonElement>("#export");
  const cancel = document.querySelector<HTMLButtonElement>("#cancel-recording");
  const stop = document.querySelector<HTMLButtonElement>("#stop-recording");
  const status = document.getElementById("action-status");
  if (!dialog || !form || !launch || !cancel || !stop || !status) return;
  const format = form.elements.namedItem("format") as HTMLSelectElement;
  const seconds = form.elements.namedItem("seconds") as HTMLInputElement;
  const submit = form.querySelector<HTMLButtonElement>("button[type=submit]");
  for (const type of videoFormats())
    format.add(new Option(type === "video/webm" ? "WebM" : "MP4", type));
  const probe = document.createElement("canvas");
  for (const opt of Array.from(format.options)) {
    if (
      ["image/webp", "image/jpeg"].includes(opt.value) &&
      !probe.toDataURL(opt.value).startsWith(`data:${opt.value}`)
    )
      opt.remove();
  }
  const update = () => {
    const video = format.value.startsWith("video/");
    const gif = format.value === "image/gif";
    for (const [id, shown] of Object.entries({
      quality: ["image/webp", "image/jpeg"].includes(format.value),
      duration: video || gif,
      "gif-note": gif,
      "video-settings": video,
    })) {
      const group = document.getElementById(id);
      if (group) {
        group.hidden = !shown;
        for (const input of group.querySelectorAll("input,select"))
          input.toggleAttribute("disabled", !shown);
      }
    }
    const limit = gifSeconds(canvas.width, canvas.height);
    const note = document.getElementById("gif-limit");
    if (note) note.textContent = String(limit);
    seconds.max = gif ? String(limit) : "60";
    if (seconds.valueAsNumber > Number(seconds.max))
      seconds.value = seconds.max;
    if (submit) submit.textContent = video || gif ? "Record" : "Download";
  };
  launch.disabled = false;
  launch.onclick = () => {
    const dimensions = document.getElementById("dimensions");
    if (dimensions)
      dimensions.textContent = `${canvas.width} × ${canvas.height} px`;
    const gif = format.querySelector<HTMLOptionElement>(
      'option[value="image/gif"]',
    );
    if (gif) {
      gif.disabled =
        !globalThis.Worker || gifSeconds(canvas.width, canvas.height) < 1;
      if (gif.disabled && gif.selected) format.value = "image/png";
    }
    update();
    dialog.showModal();
  };
  format.onchange = update;
  form.querySelector("button")?.addEventListener("click", () => dialog.close());

  const preview = import.meta.env.DEV
    ? document.querySelector<HTMLButtonElement>("#capture-preview")
    : null;
  const rename = import.meta.env.DEV
    ? document.querySelector<HTMLButtonElement>("#rename-sketch")
    : null;
  const remove = import.meta.env.DEV
    ? document.querySelector<HTMLButtonElement>("#delete-sketch")
    : null;
  if (preview) {
    preview.disabled = false;
    preview.onclick = () => capture(true);
  }
  let active: AbortController | undefined;
  const capture = async (cover = false) => {
    if (active) return;
    const controller = new AbortController();
    active = controller;
    const { signal } = controller;
    const abort = () => controller.abort();
    const { width, height } = canvas;
    const observer = new MutationObserver(() => {
      if (canvas.width !== width || canvas.height !== height)
        controller.abort(new Error("Canvas resized. Try again."));
    });
    observer.observe(canvas, {
      attributes: true,
      attributeFilter: ["width", "height"],
    });
    window.addEventListener("pagehide", abort, { signal });
    launch.disabled = true;
    if (preview) preview.disabled = true;
    if (remove) remove.disabled = true;
    if (rename) rename.disabled = true;
    cancel.onclick = abort;
    const type = format.value;
    const video = type.startsWith("video/");
    stop.hidden = cover || !video;
    cancel.hidden = !cover && !video && type !== "image/gif";
    const values = new FormData(form);
    const duration = seconds.valueAsNumber;
    try {
      if (import.meta.env.DEV && cover) {
        const { capturePreview } = await import("./preview");
        signal.throwIfAborted();
        await capturePreview(canvas, slug, signal, status, cancel);
        return;
      }
      let blob: Blob;
      status.textContent = "Processing…";
      if (video) {
        status.textContent = `Recording · ${duration}s`;
        blob = await recordVideo(canvas, {
          signal,
          stop,
          type,
          seconds: duration,
          fps: Number(values.get("fps")),
          bitrate: Number(values.get("bitrate")) * 1e6,
        });
      } else if (type === "image/gif")
        blob = await recordGif(canvas, duration, signal, status);
      else
        blob = await imageBlob(
          canvas,
          type,
          Number(values.get("quality")) / 100,
        );
      signal.throwIfAborted();
      const name = `${slug.replaceAll("/", "-")}.${type.split("/")[1]}`;
      download(blob, name);
      status.textContent = `Download started · ${name}`;
    } catch (error) {
      status.textContent =
        error instanceof Error
          ? error.name === "AbortError"
            ? "Cancelled."
            : error.message
          : "Capture failed.";
    } finally {
      observer.disconnect();
      controller.abort();
      active = undefined;
      cancel.onclick = null;
      launch.disabled = false;
      if (preview) preview.disabled = false;
      if (remove) remove.disabled = false;
      if (rename) rename.disabled = false;
      stop.hidden = cancel.hidden = true;
    }
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    dialog.close();
    void capture();
  };
  import.meta.hot?.dispose(() => active?.abort());
}
