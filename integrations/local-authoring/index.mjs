import { execFile } from "node:child_process";
import fs from "node:fs";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { sketchDates } from "../../src/scripts/gallery.mjs";
import { previewFiles, previewRename, savePreview } from "./previews.mjs";
import {
  AuthoringError,
  createSketch,
  duplicateSketch,
  normalizeName,
  sketchPath,
  sketchVersion,
} from "./sketches.mjs";

const run = promisify(execFile);
const hosts = ["localhost", "127.0.0.1", "[::1]"];
const loopback = ["127.0.0.1", "::1", "::ffff:127.0.0.1"];

async function readBody(req, fields) {
  const { host, origin } = req.headers;
  const { localPort, remoteAddress } = req.socket;
  if (
    !loopback.includes(remoteAddress) ||
    !hosts.some((h) => host === `${h}:${localPort}`) ||
    origin !== `http://${host}`
  ) {
    throw new AuthoringError(403, "Local requests only.");
  }
  if (req.method !== "POST") throw new AuthoringError(405, "POST required.");
  const preview = !fields;
  if (
    preview
      ? !/^multipart\/form-data;/i.test(req.headers["content-type"] ?? "")
      : !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(
          req.headers["content-type"] ?? "",
        )
  )
    throw new AuthoringError(415, "Unsupported content type.");
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > (preview ? 4 * 1024 * 1024 : 4096))
      throw new AuthoringError(413, "Request too large.");
    chunks.push(chunk);
  }
  if (preview) return Buffer.concat(chunks);
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    throw new AuthoringError(400, "Invalid JSON.");
  }
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.entries(body).some(
      ([key, value]) => !fields.includes(key) || typeof value !== "string",
    )
  ) {
    throw new AuthoringError(400, "Invalid sketch request.");
  }
  return body;
}

// Preflight every target before unlinking. Keep a bounded backup of the
// generated media and delete the source last, without yielding between steps.
function deleteSketch(root, { slug = "", version }) {
  const file = sketchPath(root, slug);
  if (!version) throw new AuthoringError(400, "Missing sketch version.");
  if (sketchVersion(slug, root) !== version)
    throw new AuthoringError(
      409,
      "The sketch changed. Reload before deleting.",
    );
  const media = previewFiles(root, slug);
  const removed = [];
  try {
    for (const item of media) {
      fs.unlinkSync(item.path);
      removed.push(item);
    }
    fs.unlinkSync(file);
  } catch (error) {
    console.error(error);
    let partial = false;
    for (const { path, bytes } of removed) {
      try {
        fs.writeFileSync(path, bytes, { flag: "wx" });
      } catch {
        partial = true;
      }
    }
    throw new AuthoringError(
      500,
      partial
        ? "Deletion failed. Some preview files could not be restored."
        : "Deletion failed. Check file permissions.",
    );
  }
  return file;
}

function renameSketch(root, { slug = "", version, name = "" }) {
  const base = normalizeName(name.trim().replace(/^(\d+)\s*·\s*/, "$1 "));
  if (!base || !version)
    throw new AuthoringError(400, "A name and sketch version are required.");
  const source = sketchPath(root, slug);
  const original = fs.lstatSync(source, { bigint: true });
  if (sketchVersion(slug, root) !== version)
    throw new AuthoringError(
      409,
      "The sketch changed. Reload before renaming.",
    );

  const next = slug.slice(0, slug.lastIndexOf("/") + 1) + base;
  if (next === slug) return { slug };
  const target = join(dirname(source), `${base}.sketch.ts`);
  const preview = previewRename(root, slug, next);

  // Reserve the new filename without overwriting anything. Keep the original
  // linked until the preview has moved, with no awaits between operations.
  try {
    fs.linkSync(source, target);
  } catch (error) {
    if (error.code === "EEXIST")
      throw new AuthoringError(409, "A sketch with this name already exists.");
    throw error;
  }
  function unchanged(path) {
    const file = fs.lstatSync(path, { bigint: true, throwIfNoEntry: false });
    return (
      file?.isFile() && file.ino === original.ino && file.dev === original.dev
    );
  }
  let moved = false;
  try {
    if (preview) {
      fs.renameSync(preview.from, preview.to);
      moved = true;
    }
    if (!unchanged(source) || !unchanged(target))
      throw new AuthoringError(409, "The sketch changed during renaming.");
    fs.unlinkSync(source);
  } catch (error) {
    if (moved) fs.renameSync(preview.to, preview.from);
    if (unchanged(source) && unchanged(target)) fs.unlinkSync(target);
    throw error;
  }
  return { slug: next, source, target };
}

export function middleware(root, { execute = run, onChange, onPreview } = {}) {
  return async (req, res, next) => {
    const create = req.url === "/__sketchbook/sketches";
    const duplicate = req.url === "/__sketchbook/duplicate";
    const preview = req.url === "/__sketchbook/preview";
    const rename = req.url === "/__sketchbook/rename";
    const remove = req.url === "/__sketchbook/delete";
    if (
      !create &&
      !duplicate &&
      !rename &&
      !remove &&
      !preview &&
      req.url !== "/__sketchbook/open"
    )
      return next();
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    try {
      if (rename) {
        const body = await readBody(req, ["slug", "version", "name"]);
        const { slug, source, target } = renameSketch(root, body);
        if (target) await Promise.all([onChange?.(source), onChange?.(target)]);
        res.end(JSON.stringify({ slug }));
        return;
      }
      if (remove) {
        const body = await readBody(req, ["slug", "version"]);
        const file = deleteSketch(root, body);
        await onChange?.(file);
        res.end(JSON.stringify({ deleted: body.slug }));
        return;
      }
      if (preview) {
        const result = await savePreview(
          root,
          await readBody(req),
          req.headers["content-type"],
        );
        res.end(JSON.stringify(result));
        onPreview?.();
        return;
      }
      if (create || duplicate) {
        const result = duplicate
          ? duplicateSketch(root, await readBody(req, ["slug"]))
          : createSketch(root, await readBody(req, ["name", "directory"]));
        await onChange?.(result.path);
        res.statusCode = 201;
        res.end(JSON.stringify(result));
        return;
      }
      const { slug } = await readBody(req, ["slug"]);
      const file = sketchPath(root, slug ?? "");
      try {
        await execute("code", ["--reuse-window", file], {
          shell: false,
          timeout: 10000,
        });
      } catch (error) {
        console.error(error);
        throw new AuthoringError(503, "Could not open VS Code.");
      }
      res.end("{}");
    } catch (error) {
      if (!(error instanceof AuthoringError)) console.error(error);
      res.statusCode = error instanceof AuthoringError ? error.status : 500;
      if (res.statusCode === 405) res.setHeader("Allow", "POST");
      res.end(
        JSON.stringify({
          error:
            error instanceof AuthoringError
              ? error.message
              : "Could not access sketch files.",
        }),
      );
    }
  };
}

export default {
  name: "local-authoring",
  hooks: {
    "astro:server:setup"({ server }) {
      const root = resolve(server.config.root, "src/sketches");
      const catalog = resolve(server.config.root, "src/scripts/sketches.ts");
      const pending = new Map();
      // A new file isn't an evaluated SSR module yet. Reload the glob importer
      // so Vite also refreshes Astro's cached getStaticPaths() module.
      function refresh(file) {
        if (!file.startsWith(`${root}/`) || !file.endsWith(".sketch.ts"))
          return;
        for (const env of Object.values(server.environments)) {
          if (env.name === "client") {
            if (!env.moduleGraph.getModuleById(catalog))
              env.hot.send({ type: "full-reload", path: "/index.html" });
            continue;
          }
          const mod = env.moduleGraph.getModuleById(catalog);
          if (mod) void env.reloadModule(mod).catch(console.error);
        }
        pending.get(file)?.();
      }
      // Synchronous creation and deletion finish before the watcher can
      // deliver add/unlink. Bound the wait if the watcher is unavailable.
      function onChange(path) {
        const file = resolve(server.config.root, path);
        return new Promise((done) => {
          function finish() {
            clearTimeout(deadline);
            pending.delete(file);
            done();
          }
          const deadline = setTimeout(finish, 5000);
          pending.set(file, finish);
        });
      }
      server.watcher.on("add", refresh).on("unlink", refresh);
      server.watcher.on("change", (file) => {
        if (!file.startsWith(`${root}/`) || !file.endsWith(".sketch.ts"))
          return;
        server.environments.client.hot.send("sketchbook:edited", {
          slug: file.slice(root.length + 1, -".sketch.ts".length),
          ...sketchDates(file),
        });
      });
      server.middlewares.use(
        middleware(root, {
          onChange,
          onPreview: () =>
            server.environments.client.hot.send("sketchbook:preview", {}),
        }),
      );
    },
  },
};
