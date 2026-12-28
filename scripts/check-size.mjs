// Fails if the built site sends the browser too much code. Run `pnpm build`
// first, then `pnpm check:size`.
//
// For each page in out/ it adds up the JavaScript the page's HTML loads: the
// script files it names, and the code written into the page itself. Each piece
// is compressed with gzip, roughly as the host sends it. CSS is checked file by
// file. A script written in a form it cannot read stops the check, rather than
// counting as nothing. A script that other code loads later is not in the HTML,
// so it is not counted.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

export const JS_LIMIT = 200 * 1024;
export const CSS_LIMIT = 20 * 1024;

const gzipped = (content) => gzipSync(content).length;

function cannotCount(what) {
  return new Error(`cannot count this script: ${what}`);
}

/** A tag's attributes by lower-case name, each with its value as written. */
function attributesOf(text) {
  const attribute = /([^\s=/]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g;
  return new Map(
    [...text.matchAll(attribute)].map(([, name, value = '""']) => [
      name.toLowerCase(),
      value,
    ]),
  );
}

/** An attribute's value, "" if it has none, undefined if it is not there. */
function valueOf(attributes, name) {
  const value = attributes.get(name);
  if (value === undefined) return undefined;
  // Next.js writes double quotes. Anything else is not guessed at.
  if (!value.startsWith('"')) throw cannotCount(`${name}=${value}`);
  return value.slice(1, -1);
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
    (_, text, code) => {
      const attributes = attributesOf(text);
      // Browsers from the last several years skip these.
      if (attributes.has("nomodule")) return "";
      const type = valueOf(attributes, "type")?.toLowerCase();
      // JSON is data, not code.
      if (type === "application/json" || type === "application/ld+json") {
        return "";
      }
      if (type && type !== "module" && type !== "text/javascript") {
        throw cannotCount(`type="${type}"`);
      }
      const src = valueOf(attributes, "src");
      if (src === undefined) inline += code;
      else files.add(fileFor(src));
      return "";
    },
  );

  // Scripts the page asks the browser to fetch early.
  for (const [, text] of markup.matchAll(/<link\b([^>]*)>/gi)) {
    const attributes = attributesOf(text);
    // Only a preload or modulepreload can fetch a script.
    if (!/preload/i.test(attributes.get("rel") ?? "")) continue;
    // rel is a list of words, and browsers ignore their case.
    const rel = valueOf(attributes, "rel").toLowerCase().split(/\s+/);
    const early =
      rel.includes("modulepreload") ||
      (rel.includes("preload") &&
        valueOf(attributes, "as")?.toLowerCase() === "script");
    if (!early) continue;
    const href = valueOf(attributes, "href");
    if (!href) throw cannotCount("an early fetch with no address");
    files.add(fileFor(href));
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
    .map((page) => {
      try {
        return { page, js: pageScriptSize(read(page).toString("utf8"), read) };
      } catch (error) {
        throw new Error(`${page}: ${error.message}`, { cause: error });
      }
    });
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
