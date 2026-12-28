// @vitest-environment node
import { randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { CSS_LIMIT, JS_LIMIT, measureSite, overLimit } from "./check-size.mjs";

/** A built site as file names and contents, without writing anything. */
function measure(files: Record<string, string | Buffer>) {
  return measureSite(Object.keys(files), (path: string) => {
    if (!(path in files)) throw new Error(`no such file: ${path}`);
    return Buffer.from(files[path]);
  });
}

const gzipped = (text: string) => gzipSync(text).length;
// Random bytes do not compress, so their size stays over a limit.
const tooBig = (limit: number) => randomBytes(limit + 1);

describe("measureSite", () => {
  it("adds up the scripts a page's HTML loads, each once, compressed", () => {
    const a = "console.log('a');".repeat(50);
    const b = "console.log('b');".repeat(80);
    const { pages } = measure({
      "index.html": `<link rel="preload" as="script" href="/_next/a.js"/>
        <script src="/_next/a.js?v=1" async=""></script>
        <link rel="modulepreload" href="/_next/b.js">`,
      "_next/a.js": a,
      "_next/b.js": b,
      "_next/not-loaded.js": tooBig(JS_LIMIT),
    });

    expect(pages).toEqual([
      { page: "index.html", js: gzipped(a) + gzipped(b) },
    ]);
  });

  it("counts the code written into the page, but not data", () => {
    const code = "self.x=1;".repeat(40);
    const { pages } = measure({
      "index.html": `<script>${code}</script>
        <script type="application/ld+json">{"name":"x"}</script>`,
    });

    expect(pages[0].js).toBe(gzipped(code));
  });

  it("leaves out scripts that only very old browsers load", () => {
    const { pages } = measure({
      "index.html": `<script src="/old.js" noModule=""></script>`,
      "old.js": tooBig(JS_LIMIT),
    });

    expect(pages[0].js).toBe(0);
  });

  it("does not read tags inside a script as part of the page", () => {
    const code = `x('<link rel="preload" as="script" href="/no.js">')`;
    const { pages } = measure({ "index.html": `<script>${code}</script>` });

    expect(pages[0].js).toBe(gzipped(code));
  });

  it("measures every page and every CSS file", () => {
    const css = "a{color:red}".repeat(30);
    const { pages, styles } = measure({
      "index.html": "",
      "work/one.html": "",
      "_next/site.css": css,
    });

    expect(pages.map(({ page }) => page)).toEqual([
      "index.html",
      "work/one.html",
    ]);
    expect(styles).toEqual([{ file: "_next/site.css", size: gzipped(css) }]);
  });

  it("stops if it cannot measure a script a page loads", () => {
    expect(() =>
      measure({ "index.html": `<script src="/gone.js"></script>` }),
    ).toThrow("no such file");
    expect(() =>
      measure({
        "index.html": `<script src="https://example.com/x.js"></script>`,
      }),
    ).toThrow("another site");
  });

  it.each([
    ["capitals", `<link rel="PRELOAD" as="Script" href="/a.js">`],
    ["a list", `<link rel="preload prefetch" as="script" href="/a.js">`],
    ["a module list", `<link rel="x ModulePreload" href="/a.js">`],
  ])("counts an early fetch whose rel is in %s", (_, html) => {
    const { pages } = measure({ "index.html": html, "a.js": "x()" });

    expect(pages[0].js).toBe(gzipped("x()"));
  });

  it("names the page it stopped on", () => {
    expect(() =>
      measure({
        "index.html": "",
        "work/one.html": `<script src='/a.js'></script>`,
      }),
    ).toThrow("work/one.html: cannot count");
  });

  it.each([
    [
      "a type it does not know",
      `<script type="application/javascript" src="/a.js"></script>`,
    ],
    ["single quotes", `<script src='/a.js'></script>`],
    ["no quotes", `<script src=/a.js></script>`],
    [
      "an early fetch in single quotes",
      `<link rel='preload' as='script' href='/a.js'>`,
    ],
    ["an early fetch with no address", `<link rel="modulepreload">`],
  ])("stops, not counting zero, at %s", (_, html) => {
    expect(() => measure({ "index.html": html, "a.js": "x()" })).toThrow(
      "cannot count",
    );
  });

  it("stops if there are no pages, so a wrong folder cannot pass", () => {
    expect(() => measure({})).toThrow("no pages");
  });
});

describe("overLimit", () => {
  it("allows a size at the limit and reports one byte more", () => {
    expect(
      overLimit({
        pages: [{ page: "index.html", js: JS_LIMIT }],
        styles: [{ file: "a.css", size: CSS_LIMIT }],
      }),
    ).toEqual([]);
    expect(
      overLimit({
        pages: [{ page: "index.html", js: JS_LIMIT + 1 }],
        styles: [{ file: "a.css", size: CSS_LIMIT + 1 }],
      }),
    ).toEqual(["index.html", "a.css"]);
  });
});
