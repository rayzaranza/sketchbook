import { createHash } from "node:crypto";
import {
  lstatSync,
  readdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export class AuthoringError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const suffix = ".sketch.ts";
const segment = /^[a-zA-Z0-9_-]+$/;

export function normalizeName(name) {
  if (!name.trim()) return "";
  const slug = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[ _-]+/g, "-")
    .replace(/^-|-$/g, "");
  if (
    !/^[a-z0-9-]{1,80}$/.test(slug) ||
    /^(con|prn|aux|nul|com\d|lpt\d)$/.test(slug)
  ) {
    throw new AuthoringError(
      400,
      "Use letters, numbers, spaces, underscores or hyphens (up to 80 characters).",
    );
  }
  return slug;
}

function checkedPath(root, relative, directory) {
  let path = resolve(root);
  if (realpathSync(path) !== path)
    throw new AuthoringError(403, "Invalid sketch root.");
  const parts = relative.split("/");
  for (const [i, part] of parts.entries()) {
    if (!segment.test(part) || part === "node_modules")
      throw new AuthoringError(400, "Invalid sketch path.");
    const file = !directory && i === parts.length - 1;
    path = join(path, file ? part + suffix : part);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (!stat) throw new AuthoringError(404, "Sketch or directory not found.");
    if (file ? !stat.isFile() : !stat.isDirectory())
      throw new AuthoringError(403, "Invalid sketch path.");
  }
  return path;
}

export function sketchPath(root, slug) {
  return checkedPath(root, slug, false);
}

const defaultRoot = fileURLToPath(
  new URL("../../src/sketches", import.meta.url),
);

export function sketchVersion(slug, root = defaultRoot) {
  const file = sketchPath(root, slug);
  const { ino, ctimeNs } = lstatSync(file, { bigint: true });
  // Rapid recreation can reuse both an inode and a filesystem timestamp.
  return createHash("sha256")
    .update(`${slug}:${ino}:${ctimeNs}:`)
    .update(readFileSync(file))
    .digest("hex");
}

export function directories(root = defaultRoot) {
  const result = [];
  function visit(path, prefix) {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      if (
        !entry.isDirectory() ||
        !segment.test(entry.name) ||
        entry.name === "node_modules"
      )
        continue;
      const relative = prefix + entry.name;
      result.push(relative);
      visit(join(path, entry.name), `${relative}/`);
    }
  }
  if (realpathSync(root) === root) visit(root, "");
  return result.sort();
}

function template() {
  const snippet = JSON.parse(
    readFileSync(
      new URL("../../.vscode/sketch.code-snippets", import.meta.url),
      "utf8",
    ),
  );
  const source = snippet.Sketch.body
    .filter((line) => line.trim() !== "$0")
    .join("\n")
    .replaceAll("{\n}", "{}");
  if (source.includes("$"))
    throw new Error("Unsupported sketch snippet placeholder");
  return `${source}\n`;
}

export function createSketch(root, { name = "", directory = "lab" }) {
  const custom = normalizeName(name);
  const folder = checkedPath(root, directory, true);
  const source = template();
  let next = 1n;
  if (!custom) {
    for (const file of readdirSync(folder)) {
      const match = /^untitled-(\d+)\.sketch\.ts$/.exec(file);
      if (match && BigInt(match[1]) >= next) next = BigInt(match[1]) + 1n;
    }
  }
  return writeSketch(
    root,
    `${directory}/${custom || "untitled"}`,
    source,
    custom ? undefined : next,
  );
}

export function duplicateSketch(root, { slug = "" }) {
  const source = readFileSync(sketchPath(root, slug));
  const digits = /-(\d+)$/.exec(slug)?.[1] ?? "";
  const stem = digits ? slug.slice(0, -digits.length - 1) : slug;
  return writeSketch(
    root,
    stem,
    source,
    BigInt(digits || "0") + 1n,
    Math.max(3, digits.length),
  );
}

function writeSketch(root, stem, source, next, width = 3) {
  while (true) {
    const slug =
      next === undefined
        ? stem
        : `${stem}-${String(next++).padStart(width, "0")}`;
    try {
      writeFileSync(join(root, slug + suffix), source, { flag: "wx" });
      return {
        slug,
        path: `src/sketches/${slug}${suffix}`,
        url: `/sketches/${slug}`,
      };
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      if (next === undefined)
        throw new AuthoringError(
          409,
          "A sketch with this name already exists.",
        );
    }
  }
}
