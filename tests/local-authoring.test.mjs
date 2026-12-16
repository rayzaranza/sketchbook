import assert from "node:assert/strict";
import {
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
    "export function setup() {}\n\nexport function draw() {}\n",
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
