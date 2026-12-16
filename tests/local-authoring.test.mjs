import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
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
  const root = join(dir, "sketches");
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
    Buffer.from(typeof body === "string" ? body : JSON.stringify(body)),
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
