import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { AuthoringError, sketchPath } from "./sketches.mjs";

const poster = "poster.webp";
const webm = "preview.webm";
const mp4 = "preview.mp4";

function invalid() {
  throw new AuthoringError(400, "Invalid preview media.");
}

async function media(file, isPoster) {
  if (!(file instanceof File) || file.size < 32) invalid();
  if (file.size > (isPoster ? 512 * 1024 : 3 * 1024 * 1024))
    throw new AuthoringError(413, "Preview too large.");
  const bytes = Buffer.from(await file.arrayBuffer());
  return [identify(bytes, file.type, isPoster), bytes];
}

function identify(bytes, type, isPoster) {
  const tag = (start, length = 4) =>
    bytes.toString("latin1", start, start + length);
  if (isPoster) {
    if (
      type === "image/webp" &&
      tag(0) === "RIFF" &&
      bytes.readUInt32LE(4) + 8 === bytes.length &&
      tag(8) === "WEBP" &&
      ["VP8 ", "VP8L", "VP8X"].includes(tag(12))
    )
      return poster;
  } else {
    if (
      type === "video/webm" &&
      bytes.readUInt32BE(0) === 0x1a45dfa3 &&
      bytes.subarray(0, 128).includes("webm")
    )
      return webm;
    if (
      type === "video/mp4" &&
      tag(4) === "ftyp" &&
      bytes.readUInt32BE(0) >= 16 &&
      bytes.includes("mdat")
    )
      return mp4;
  }
  invalid();
}

// The caller has already validated the slug against an existing sketch.
function previewDirectory(root, slug, create) {
  let parent = resolve(root, "../..");
  if (realpathSync(parent) !== parent) invalid();
  const parts = slug.split("/");
  const name = parts.pop();
  for (const part of ["public", "previews", ...parts]) {
    parent = join(parent, part);
    const stat = lstatSync(parent, { throwIfNoEntry: false });
    if (!stat && !create) return;
    if (!stat) mkdirSync(parent);
    else if (!stat.isDirectory())
      throw new AuthoringError(403, "Invalid preview destination.");
  }
  const target = join(parent, `${name}.preview`);
  const existing = lstatSync(target, { throwIfNoEntry: false });
  if (existing && !existing.isDirectory())
    throw new AuthoringError(403, "Invalid preview destination.");
  return { parent, target, existing };
}

export function previewFiles(root, slug) {
  const directory = previewDirectory(root, slug, false);
  if (!directory?.existing) return [];
  const files = [];
  for (const [name, type] of [
    [poster, "image/webp"],
    [webm, "video/webm"],
    [mp4, "video/mp4"],
  ]) {
    const path = join(directory.target, name);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (!stat) continue;
    if (!stat.isFile() || stat.size < 32 || stat.size > 3 * 1024 * 1024)
      throw new AuthoringError(
        409,
        "Unexpected preview file. Nothing was deleted.",
      );
    const bytes = readFileSync(path);
    identify(bytes, type, name === poster);
    files.push({ path, bytes });
  }
  return files;
}

// Both slugs are in the same validated sketch directory. Only move a
// generated preview folder, never auxiliary files or symbolic links.
export function previewRename(root, slug, nextSlug) {
  const current = previewDirectory(root, slug, false);
  const next = previewDirectory(root, nextSlug, false);
  if (next?.existing && readdirSync(next.target).length)
    throw new AuthoringError(409, "A preview already exists for this name.");
  if (!current?.existing) return;
  const files = previewFiles(root, slug);
  if (readdirSync(current.target).length !== files.length)
    throw new AuthoringError(409, "Preview folder contains unexpected files.");
  if (files.length) return { from: current.target, to: next.target };
}

export async function savePreview(root, data, type) {
  let form;
  try {
    form = await new Response(data, {
      headers: { "Content-Type": type },
    }).formData();
  } catch {
    invalid();
  }
  const slug = form.get("slug");
  if (
    typeof slug !== "string" ||
    [...form.keys()].some(
      (key) =>
        !["slug", "poster", "video"].includes(key) ||
        form.getAll(key).length !== 1,
    )
  )
    invalid();
  const files = [await media(form.get("poster"), true)];
  if (form.has("video")) files.push(await media(form.get("video"), false));
  sketchPath(root, slug);

  // No awaits between path checks and replacement. A sibling staging folder
  // keeps the poster and optional clip together, even when switching formats.
  const { parent, target, existing } = previewDirectory(root, slug, true);
  if (
    existing &&
    readdirSync(target, { withFileTypes: true }).some(
      (entry) => !entry.isFile() || ![poster, webm, mp4].includes(entry.name),
    )
  )
    throw new AuthoringError(409, "Preview folder contains unexpected files.");
  const stage = mkdtempSync(join(parent, ".capture-"));
  const backup = join(stage, "previous");
  const next = join(stage, "next");
  try {
    mkdirSync(next);
    for (const [file, bytes] of files)
      writeFileSync(join(next, file), bytes, { flag: "wx" });
    if (existing) renameSync(target, backup);
    try {
      renameSync(next, target);
    } catch (error) {
      if (existing) renameSync(backup, target);
      throw error;
    }
    if (existing) rmSync(backup, { recursive: true });
  } finally {
    // Never delete a backup if rollback itself failed.
    if (!lstatSync(backup, { throwIfNoEntry: false }))
      rmSync(stage, { recursive: true, force: true });
  }
  return { animated: files.length === 2 };
}
