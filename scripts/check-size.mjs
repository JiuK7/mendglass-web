// Fails if the built site sends the browser too much code. Run `pnpm build`
// first, then `pnpm check:size`.
//
// For each page in out/ it adds up the JavaScript the page's HTML loads: the
// script files it names, and the code written into the page itself. Each piece
// is compressed with gzip, roughly as the host sends it. CSS is checked file by
// file.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

export const JS_LIMIT = 200 * 1024;
export const CSS_LIMIT = 20 * 1024;

const gzipped = (content) => gzipSync(content).length;

/** An attribute's value, "" if it has none, undefined if it is not there. */
function attribute(attributes, name) {
  const match = new RegExp(`(?:^|\\s)${name}(?:="([^"]*)"|(?=\\s|/|$))`, "i");
  const found = attributes.match(match);
  return found ? (found[1] ?? "") : undefined;
}

/** Turns an address in a page into a file name in the built site. */
function fileFor(address) {
  if (/^([a-z]+:|\/\/)/i.test(address)) {
    throw new Error(`cannot measure a script from another site: ${address}`);
  }
  return decodeURIComponent(address.split(/[?#]/)[0]).replace(/^\//, "");
}

function pageScriptSize(html, read) {
  const files = new Set();
  let inline = "";

  const markup = html.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
    (_, attributes, code) => {
      // Browsers from the last several years skip these.
      if (attribute(attributes, "noModule") !== undefined) return "";
      // A script of another type, such as JSON, is data, not code.
      const type = attribute(attributes, "type");
      if (type && !/^(module|text\/javascript)$/i.test(type)) return "";
      const src = attribute(attributes, "src");
      if (src === undefined) inline += code;
      else files.add(fileFor(src));
      return "";
    },
  );

  // Scripts the page asks the browser to fetch early.
  for (const [, attributes] of markup.matchAll(/<link\b([^>]*)>/gi)) {
    const rel = attribute(attributes, "rel");
    const early =
      rel === "modulepreload" ||
      (rel === "preload" && attribute(attributes, "as") === "script");
    if (early) files.add(fileFor(attribute(attributes, "href")));
  }

  let size = inline ? gzipped(inline) : 0;
  for (const file of files) size += gzipped(read(file));
  return size;
}

/**
 * @param {string[]} files Every file in the built site, with "/" between folders.
 * @param {(file: string) => Buffer} read
 */
export function measureSite(files, read) {
  const sorted = [...files].sort();
  const pages = sorted
    .filter((file) => file.endsWith(".html"))
    .map((page) => ({
      page,
      js: pageScriptSize(read(page).toString("utf8"), read),
    }));
  if (pages.length === 0) throw new Error("no pages to measure");

  const styles = sorted
    .filter((file) => file.endsWith(".css"))
    .map((file) => ({ file, size: gzipped(read(file)) }));

  return { pages, styles };
}

/** The names of the pages and CSS files over their limit. */
export function overLimit({ pages, styles }) {
  return [
    ...pages.filter(({ js }) => js > JS_LIMIT).map(({ page }) => page),
    ...styles.filter(({ size }) => size > CSS_LIMIT).map(({ file }) => file),
  ];
}

function main(folder) {
  const files = readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((file) => statSync(join(folder, file)).isFile())
    .map((file) => file.replaceAll("\\", "/"));
  const result = measureSite(files, (file) => readFileSync(join(folder, file)));

  const kib = (size) => `${(size / 1024).toFixed(1)} KiB`;
  console.log(`JavaScript each page loads (limit ${kib(JS_LIMIT)}, gzip)`);
  for (const { page, js } of result.pages) console.log(`  ${kib(js)}  ${page}`);
  console.log(`CSS files (limit ${kib(CSS_LIMIT)} each, gzip)`);
  for (const { file, size } of result.styles) {
    console.log(`  ${kib(size)}  ${file}`);
  }

  const over = overLimit(result);
  if (over.length > 0) {
    console.error(`Over the limit: ${over.join(", ")}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main("out");
