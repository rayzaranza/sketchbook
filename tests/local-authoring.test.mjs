import assert from "node:assert/strict";
import fs, {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import test from "node:test";
import { middleware } from "../integrations/local-authoring/index.mjs";
import {
  createSketch,
  directories,
  normalizeName,
  sketchPath,
  sketchVersion,
} from "../integrations/local-authoring/sketches.mjs";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "sketchbook-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, "src", "sketches");
  for (const path of ["lab", "book/chapter"])
    mkdirSync(join(root, path), { recursive: true });
  return root;
}

test("normalize names without accepting paths, extensions or reserved names", () => {
  assert.equal(normalizeName(" 03 Órbita__Azul  "), "03-orbita-azul");
  assert.equal(normalizeName("  "), "");
  for (const name of [
    "../test",
    "abc.ts",
    "foo/bar",
    "foo\\bar",
    "!",
    "NUL",
    "com1",
    "a\nb",
    "a".repeat(81),
  ]) {
    assert.throws(() => normalizeName(name), { status: 400 });
  }
});

test("directory-specific sequence, paths, snippet and collision preservation", (t) => {
  const root = fixture(t);
  writeFileSync(join(root, "lab/untitled-010.sketch.ts"), "test");
  writeFileSync(join(root, "lab/untitled-020.ts"), "helper");
  assert.equal(createSketch(root, {}).slug, "lab/untitled-011");
  assert.equal(
    createSketch(root, { directory: "book/chapter", name: " " }).slug,
    "book/chapter/untitled-001",
  );
  const result = createSketch(root, { name: "Água" });
  assert.deepEqual(result, {
    slug: "lab/agua",
    path: "src/sketches/lab/agua.sketch.ts",
    url: "/sketches/lab/agua",
  });
  const path = sketchPath(root, result.slug);
  assert.equal(
    readFileSync(path, "utf8"),
    "export function setup() {}\n\nexport function draw() {\n  background(0);\n}\n",
  );
  writeFileSync(path, "original");
  assert.throws(() => createSketch(root, { name: "agua" }), { status: 409 });
  assert.equal(readFileSync(path, "utf8"), "original");
});

test("reject traversal, helpers, symlink ancestors and symlink targets", (t) => {
  const root = fixture(t);
  const outside = join(root, "../outside");
  mkdirSync(outside);
  const target = join(outside, "original.sketch.ts");
  writeFileSync(target, "original");
  symlinkSync(outside, join(root, "link"));
  symlinkSync(target, join(root, "lab/link.sketch.ts"));
  writeFileSync(join(root, "lab/Walker.ts"), "helper");
  assert.deepEqual(directories(root), ["book", "book/chapter", "lab"]);
  for (const directory of [
    "",
    "../outside",
    "/tmp",
    "lab/..",
    "link",
    "nope",
    "book//chapter",
  ]) {
    assert.throws(() => createSketch(root, { directory }));
  }
  for (const slug of [
    "../outside/original",
    "lab/Walker.ts",
    "lab/Walker",
    "lab/link",
    "link/original",
    "/tmp/test",
    "lab/x;code",
  ]) {
    assert.throws(() => sketchPath(root, slug));
  }
  assert.throws(() => createSketch(root, { name: "link" }), { status: 409 });
  assert.equal(readFileSync(target, "utf8"), "original");
});

function request(handler, body, options = {}) {
  const req = Readable.from([
    Buffer.from(
      typeof body === "string" || Buffer.isBuffer(body)
        ? body
        : JSON.stringify(body),
    ),
  ]);
  req.url = `/__sketchbook/${options.endpoint ?? "sketches"}`;
  req.socket = { remoteAddress: options.remote ?? "::1", localPort: 4444 };
  req.method = options.method ?? "POST";
  req.headers = {
    host: "localhost:4444",
    origin: "http://localhost:4444",
    "content-type": "application/json",
    ...options.headers,
  };
  const res = {
    statusCode: 200,
    setHeader() {},
    end(data) {
      this.body = JSON.parse(data);
    },
  };
  return handler(req, res).then(() => res);
}

test("concurrent automatic and named requests never share a destination", async (t) => {
  const handler = middleware(fixture(t));
  const many = await Promise.all(
    Array.from({ length: 8 }, () => request(handler, {})),
  );
  assert.equal(new Set(many.map((r) => r.body.slug)).size, 8);
  const named = await Promise.all([
    request(handler, { name: "Teste" }),
    request(handler, { name: "teste" }),
  ]);
  assert.deepEqual(named.map((r) => r.statusCode).sort(), [201, 409]);
});

test("restrict method, origin, host, peer, media type, payload and size", async (t) => {
  const handler = middleware(fixture(t));
  for (const [options, status] of [
    [{ method: "GET" }, 405],
    [{ headers: { origin: "https://example.com" } }, 403],
    [{ headers: { origin: undefined } }, 403],
    [
      {
        headers: {
          host: "example.com:4444",
          origin: "http://example.com:4444",
        },
      },
      403,
    ],
    [
      { headers: { host: "localhost:8080", origin: "http://localhost:8080" } },
      403,
    ],
    [{ remote: "192.168.0.3" }, 403],
    [{ headers: { "content-type": "text/plain" } }, 415],
  ])
    assert.equal((await request(handler, {}, options)).statusCode, status);
  for (const body of [
    "{",
    null,
    [],
    { name: 1 },
    { directory: false },
    { code: "draw()" },
    { command: "code" },
  ]) {
    assert.equal((await request(handler, body)).statusCode, 400);
  }
  assert.equal((await request(handler, "x".repeat(4097))).statusCode, 413);
});

test("editor uses explicit arguments and a launch failure preserves the file", async (t) => {
  const root = fixture(t);
  const { slug } = createSketch(root, {});
  const path = sketchPath(root, slug);
  const execute = t.mock.fn(async () => {
    throw new Error("ENOENT");
  });
  t.mock.method(console, "error", () => {});
  const handler = middleware(root, { execute });
  const options = { endpoint: "open" };
  for (const body of [
    {},
    { slug: "../lab" },
    { slug, command: "code" },
    { slug: "lab/Walker.ts" },
  ]) {
    assert.equal((await request(handler, body, options)).statusCode, 400);
  }
  assert.equal((await request(handler, { slug }, options)).statusCode, 503);
  assert.equal(execute.mock.callCount(), 1);
  assert.deepEqual(execute.mock.calls[0].arguments, [
    "code",
    ["--reuse-window", path],
    { shell: false, timeout: 10000 },
  ]);
  assert.equal(sketchPath(root, slug), path);
});

// Only container headers are inspected by the server. Playback belongs to the browser.
function previewForm(video, slug = "lab/example") {
  const form = new FormData();
  form.set("slug", slug);
  const poster = Buffer.alloc(40);
  poster.write("RIFF");
  poster.writeUInt32LE(32, 4);
  poster.write("WEBPVP8 ", 8);
  form.set(
    "poster",
    new Blob([poster], { type: "image/webp" }),
    "untrusted-name",
  );
  if (video) {
    const clip = Buffer.alloc(64);
    if (video === "webm") {
      clip.writeUInt32BE(0x1a45dfa3);
      clip.write("webm", 16);
    } else {
      clip.writeUInt32BE(20);
      clip.write("ftyp", 4);
      clip.write("mdat", 24);
    }
    form.set("video", new Blob([clip], { type: `video/${video}` }));
  }
  return form;
}

async function upload(handler, form, headers = {}) {
  const response = new Response(form);
  return request(handler, Buffer.from(await response.arrayBuffer()), {
    endpoint: "preview",
    headers: {
      "content-type": response.headers.get("content-type"),
      ...headers,
    },
  });
}

test("preview updates replace whole sets, including format and poster-only changes", async (t) => {
  const root = fixture(t);
  createSketch(root, { name: "example" });
  const handler = middleware(root);
  const folder = join(root, "../../public/previews/lab/example.preview");
  for (const video of ["webm", "mp4", null]) {
    const res = await upload(handler, previewForm(video));
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.animated, Boolean(video));
    assert.deepEqual(
      readdirSync(folder).sort(),
      video ? ["poster.webp", `preview.${video}`] : ["poster.webp"],
    );
  }
  const updates = await Promise.all(
    ["webm", "mp4"].map((type) => upload(handler, previewForm(type))),
  );
  assert(updates.every((r) => r.statusCode === 200));
  assert.equal(readdirSync(folder).length, 2);
  assert.deepEqual(readdirSync(join(folder, "..")), ["example.preview"]);
});

test("preview validation preserves an existing pair on invalid requests", async (t) => {
  const root = fixture(t);
  const handler = middleware(root);
  createSketch(root, { name: "example" });
  const folder = join(root, "../../public/previews/lab/example.preview");
  await upload(handler, previewForm("webm"));
  const poster = readFileSync(join(folder, "poster.webp"));
  assert.equal(
    (await upload(handler, previewForm(), { origin: "https://example.com" }))
      .statusCode,
    403,
  );
  assert.equal(
    (await upload(handler, previewForm(null, "../outside"))).statusCode,
    400,
  );
  assert.equal(
    (await upload(handler, previewForm(null, "lab/nope"))).statusCode,
    404,
  );
  for (const [field, type, size, status] of [
    ["poster", "image/webp", 64, 400],
    ["video", "video/mp4", 64, 400],
    ["video", "video/webm", 64, 400],
    ["poster", "image/png", 64, 400],
    ["video", "video/webm", 3200000, 413],
    ["poster", "image/webp", 600000, 413],
    ["extra", "text/plain", 1, 400],
  ]) {
    const form = previewForm();
    form.set(field, new Blob([new Uint8Array(size)], { type }));
    assert.equal((await upload(handler, form)).statusCode, status);
  }
  assert.deepEqual(readFileSync(join(folder, "poster.webp")), poster);
  assert.deepEqual(readdirSync(folder).sort(), ["poster.webp", "preview.webm"]);
  writeFileSync(join(folder, "notes.txt"), "keep");
  assert.equal((await upload(handler, previewForm())).statusCode, 409);
  assert.equal(readFileSync(join(folder, "notes.txt"), "utf8"), "keep");
});

test("reject symlinks in preview destinations", async (t) => {
  const root = fixture(t);
  createSketch(root, { name: "example" });
  const parent = join(root, "../../public/previews");
  mkdirSync(parent, { recursive: true });
  symlinkSync(root, join(parent, "lab"));
  assert.equal((await upload(middleware(root), previewForm())).statusCode, 403);
  assert.deepEqual(readdirSync(root).sort(), ["book", "lab"]);
});

function deletion(t) {
  const root = fixture(t);
  const { slug } = createSketch(root, { name: "example" });
  const file = sketchPath(root, slug);
  const handler = middleware(root);
  const body = { slug, version: sketchVersion(slug, root) };
  const folder = join(root, "../../public/previews/lab/example.preview");
  const remove = (payload = body, options = {}) =>
    request(handler, payload, { endpoint: "delete", ...options });
  return { root, handler, body, folder, file, remove };
}

test("delete only the selected source and generated media, leaving directories and other assets", async (t) => {
  const { root, handler, folder, file, remove } = deletion(t);
  await upload(handler, previewForm("mp4"));
  const other = createSketch(root, { name: "other" });
  const helper = join(root, "lab/Walker.ts");
  writeFileSync(helper, "helper");
  writeFileSync(join(folder, "keep.txt"), "other");
  const result = await remove();
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, { deleted: "lab/example" });
  assert.equal(fs.existsSync(file), false);
  assert.deepEqual(readdirSync(folder), ["keep.txt"]);
  assert.equal(readFileSync(helper, "utf8"), "helper");
  assert(sketchPath(root, other.slug));
});

test("simultaneous deletes, missing files and stale requests after slug reuse", async (t) => {
  const { root, body, file, remove } = deletion(t);
  const responses = await Promise.all([remove(), remove()]);
  assert.deepEqual(responses.map((r) => r.statusCode).sort(), [200, 404]);
  createSketch(root, { name: "example" });
  writeFileSync(file, "new sketch");
  assert.equal((await remove()).statusCode, 409);
  assert.equal(readFileSync(file, "utf8"), "new sketch");
  assert.equal(
    (await remove({ ...body, version: sketchVersion(body.slug, root) }))
      .statusCode,
    200,
  );
});

test("delete rejects malformed, nonlocal and out-of-scope requests", async (t) => {
  const { file, body, remove } = deletion(t);
  for (const slug of [
    "../example",
    "/tmp/example",
    "lab/../example",
    "lab/Walker.ts",
    "lab/example.sketch.ts",
    "lab\\example",
    "",
  ]) {
    assert.equal((await remove({ ...body, slug })).statusCode, 400);
  }
  for (const payload of [
    {},
    { slug: body.slug },
    { ...body, version: 12 },
    { ...body, path: file },
  ]) {
    assert.equal((await remove(payload)).statusCode, 400);
  }
  assert.equal(
    (await remove(body, { headers: { origin: "https://example.com" } }))
      .statusCode,
    403,
  );
  assert.equal(
    (await remove(body, { headers: { host: "example.com:4444" } })).statusCode,
    403,
  );
  assert.equal((await remove(body, { method: "GET" })).statusCode, 405);
  assert(fs.existsSync(file));
});

test("delete rejects symlinks before touching source or media", async (t) => {
  const { root, handler, file, body, folder, remove } = deletion(t);
  await upload(handler, previewForm("webm"));
  symlinkSync(file, join(root, "lab/link.sketch.ts"));
  assert.equal((await remove({ ...body, slug: "lab/link" })).statusCode, 403);
  symlinkSync(file, join(folder, "preview.mp4"));
  assert.equal((await remove()).statusCode, 409);
  fs.renameSync(folder, `${folder}-real`);
  symlinkSync(`${folder}-real`, folder);
  assert.equal((await remove()).statusCode, 403);
  assert(fs.existsSync(file));
  assert.equal(readdirSync(folder).length, 3);
});

test("delete restores media on source failure and reports incomplete rollback", async (t) => {
  const { handler, file, folder, remove } = deletion(t);
  await upload(handler, previewForm("webm"));
  const poster = join(folder, "poster.webp");
  const before = readFileSync(poster);
  const unlink = fs.unlinkSync;
  const mock = t.mock.method(fs, "unlinkSync", (path) => {
    if (path !== file) return unlink(path);
    throw new Error("source locked");
  });
  t.mock.method(console, "error", () => {});
  try {
    const restored = await remove();
    assert.equal(restored.statusCode, 500);
    assert.deepEqual(readFileSync(poster), before);
    assert.equal(readdirSync(folder).length, 2);
    mock.mock.mockImplementation((path) => {
      if (path !== file) return unlink(path);
      writeFileSync(poster, "changed", { flag: "wx" });
      throw new Error("source locked");
    });
    const partial = await remove();
    assert.equal(partial.statusCode, 500);
    assert.match(partial.body.error, /could not be restored/);
    assert.equal(readFileSync(poster, "utf8"), "changed");
    assert(fs.existsSync(file));
  } finally {
    mock.mock.restore();
  }
});

test("rename keeps the directory, source and generated preview together", async (t) => {
  const root = fixture(t);
  const { slug } = createSketch(root, {
    directory: "book/chapter",
    name: "first",
  });
  const source = sketchPath(root, slug);
  writeFileSync(source, "original");
  const handler = middleware(root);
  await upload(handler, previewForm("webm", slug));
  const version = sketchVersion(slug, root);
  const result = await request(
    handler,
    { slug, version, name: "00 · Órbita Azul" },
    { endpoint: "rename" },
  );
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.slug, "book/chapter/00-orbita-azul");
  assert.equal(
    readFileSync(sketchPath(root, result.body.slug), "utf8"),
    "original",
  );
  assert(!fs.existsSync(source));
  const directory = join(root, "../../public/previews/book/chapter");
  assert(!fs.existsSync(join(directory, "first.preview")));
  assert.deepEqual(
    readdirSync(join(directory, "00-orbita-azul.preview")).sort(),
    ["poster.webp", "preview.webm"],
  );
});

test("rename rejects stale, unsafe and conflicting requests without overwriting files", async (t) => {
  const { root, handler, body, file, folder } = deletion(t);
  const rename = (changes, options = {}) =>
    request(
      handler,
      { ...body, name: "next", ...changes },
      { endpoint: "rename", ...options },
    );
  for (const name of [
    "",
    "  ",
    "../outside",
    "folder/name",
    "test.ts",
    "con",
  ]) {
    assert.equal((await rename({ name })).statusCode, 400);
  }
  assert.equal((await rename({ slug: "../outside" })).statusCode, 400);
  assert.equal((await rename({ version: "stale" })).statusCode, 409);
  assert.equal((await rename({ directory: "book" })).statusCode, 400);
  assert.equal(
    (await rename({}, { headers: { origin: "https://example.com" } }))
      .statusCode,
    403,
  );
  assert.equal((await rename({}, { method: "GET" })).statusCode, 405);
  const target = join(root, "lab/other.sketch.ts");
  writeFileSync(target, "keep");
  assert.equal((await rename({ name: "Other" })).statusCode, 409);
  assert.equal(readFileSync(target, "utf8"), "keep");
  symlinkSync(target, join(root, "lab/linked.sketch.ts"));
  assert.equal((await rename({ name: "linked" })).statusCode, 409);
  await upload(handler, previewForm("mp4"));
  const conflict = join(folder, "../conflict.preview");
  mkdirSync(conflict);
  writeFileSync(join(conflict, "poster.webp"), "keep");
  assert.equal((await rename({ name: "conflict" })).statusCode, 409);
  symlinkSync(folder, join(folder, "../unsafe.preview"));
  assert.equal((await rename({ name: "unsafe" })).statusCode, 403);
  writeFileSync(join(folder, "notes.txt"), "keep");
  assert.equal((await rename({})).statusCode, 409);
  assert(fs.existsSync(file));
  assert(!fs.existsSync(join(root, "lab/next.sketch.ts")));
  assert.equal(readFileSync(join(conflict, "poster.webp"), "utf8"), "keep");
});

test("rename rolls back the preview and new link if removing the old link fails", async (t) => {
  const { root, handler, body, file, folder } = deletion(t);
  await upload(handler, previewForm("webm"));
  const unlink = fs.unlinkSync;
  t.mock.method(console, "error", () => {});
  const mock = t.mock.method(fs, "unlinkSync", (path) => {
    if (path === file) throw new Error("source locked");
    unlink(path);
  });
  try {
    const result = await request(
      handler,
      { ...body, name: "next" },
      { endpoint: "rename" },
    );
    assert.equal(result.statusCode, 500);
    assert(fs.existsSync(file));
    assert(fs.existsSync(join(folder, "preview.webm")));
    assert(!fs.existsSync(join(root, "lab/next.sketch.ts")));
    assert(!fs.existsSync(join(folder, "../next.preview")));
  } finally {
    mock.mock.restore();
  }
});

test("only one concurrent rename succeeds for a sketch without a preview", async (t) => {
  const { handler, root, body } = deletion(t);
  const results = await Promise.all(
    ["one", "two"].map((name) =>
      request(handler, { ...body, name }, { endpoint: "rename" }),
    ),
  );
  assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 404]);
  assert.equal(readdirSync(join(root, "lab")).length, 1);
});

test("duplicate increments only the final suffix and copies the source byte for byte", async (t) => {
  const root = fixture(t);
  const changed = [];
  const handler = middleware(root, { onChange: (path) => changed.push(path) });
  const source = Buffer.from("\uFEFF// variação\r\nexport function setup() {}");
  const chapter = "nature-of-code/00-randomness";
  mkdirSync(join(root, chapter), { recursive: true });
  for (const [slug, expected] of [
    ["lab/walker", "lab/walker-001"],
    ["lab/walker-001", "lab/walker-002"],
    ["lab/walker-009", "lab/walker-010"],
    ["lab/walker-999", "lab/walker-1000"],
    ["lab/test-0009", "lab/test-0010"],
    ["lab/untitled-003", "lab/untitled-004"],
    [`${chapter}/01-random-walk`, `${chapter}/01-random-walk-001`],
  ]) {
    const original = join(root, `${slug}.sketch.ts`);
    if (slug !== "lab/walker-001") writeFileSync(original, source);
    const result = await request(handler, { slug }, { endpoint: "duplicate" });
    assert.equal(result.statusCode, 201);
    assert.equal(result.body.slug, expected);
    assert.equal(result.body.url, `/sketches/${expected}`);
    assert.equal(changed.at(-1), `src/sketches/${expected}.sketch.ts`);
    assert.deepEqual(readFileSync(sketchPath(root, expected)), source);
    assert.deepEqual(readFileSync(original), source);
  }
});

test("duplicate skips occupied paths and concurrent copies without copying other files", async (t) => {
  const root = fixture(t);
  const lab = join(root, "lab");
  const previews = join(root, "../../public/previews/lab");
  mkdirSync(join(previews, "a.preview"), { recursive: true });
  writeFileSync(join(previews, "a.preview/poster.webp"), "poster");
  writeFileSync(join(lab, "a.sketch.ts"), "source");
  writeFileSync(join(lab, "a.ts"), "helper");
  writeFileSync(join(lab, "a-001.sketch.ts"), "existing");
  symlinkSync(join(lab, "a.ts"), join(lab, "a-002.sketch.ts"));
  const handler = middleware(root);
  const results = await Promise.all(
    Array.from({ length: 3 }, () =>
      request(handler, { slug: "lab/a" }, { endpoint: "duplicate" }),
    ),
  );
  assert.deepEqual(results.map((r) => r.body.slug).sort(), [
    "lab/a-003",
    "lab/a-004",
    "lab/a-005",
  ]);
  assert.equal(readFileSync(join(lab, "a-001.sketch.ts"), "utf8"), "existing");
  assert.equal(readFileSync(join(lab, "a.ts"), "utf8"), "helper");
  assert.deepEqual(readdirSync(previews), ["a.preview"]);
  assert.equal(readdirSync(lab).length, 7);
});

test("duplicate rejects invalid sources and client-selected destinations", async (t) => {
  const root = fixture(t);
  const handler = middleware(root);
  const { slug } = createSketch(root, { name: "original" });
  symlinkSync(sketchPath(root, slug), join(root, "lab/link.sketch.ts"));
  symlinkSync(join(root, "lab"), join(root, "alias"));
  for (const [body, status] of [
    [{}, 400],
    [{ slug: "lab/missing" }, 404],
    [{ slug: "../lab/original" }, 400],
    [{ slug: "alias/original" }, 403],
    [{ slug: "lab/link" }, 403],
    [{ slug, directory: "book" }, 400],
    [{ slug, name: "custom" }, 400],
  ]) {
    assert.equal(
      (await request(handler, body, { endpoint: "duplicate" })).statusCode,
      status,
    );
  }
});
