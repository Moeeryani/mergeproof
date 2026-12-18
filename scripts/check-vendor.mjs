// Hash the shipped files offline. Optionally compare with a reviewed, isolated npm install.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const prefix = process.argv[2] && resolve(process.argv[2]);
const vendor = new URL("../skills/mergeproof/scripts/vendor/", import.meta.url);
const entries = JSON.parse(
  readFileSync(new URL("../docs/releases/v0.4.0-vendor.json", import.meta.url)),
);
const lock =
  prefix && JSON.parse(readFileSync(resolve(prefix, "package-lock.json")));
const files = ["README.md"];
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
assert.deepEqual(
  entries.map((e) => e.name),
  ["esbuild", "yaml", "@babel/parser", "graphql"],
);
for (const { name, version, license, integrity } of entries) {
  if (!prefix) continue;
  const key = "node_modules/" + name;
  const upstream = JSON.parse(
    readFileSync(resolve(prefix, key, "package.json")),
  );
  assert.equal(upstream.name, name);
  assert.equal(upstream.version, version);
  assert.equal(upstream.license, license);
  assert.equal(lock.packages[key].version, version);
  assert.equal(lock.packages[key].integrity, integrity);
}
const build =
  prefix &&
  (
    await import(
      pathToFileURL(resolve(prefix, "node_modules/esbuild/lib/main.js"))
    )
  ).build;
for (const row of entries.slice(1)) {
  const { id, name, entry, symbol, platform } = row;
  const bundle = id + ".mjs",
    notice = "LICENSE-" + id;
  files.push(bundle, notice);
  const source = readFileSync(new URL(bundle, vendor));
  const license = readFileSync(new URL(notice, vendor));
  assert.equal(digest(source), row.sha256, bundle);
  assert.equal(digest(license), row.licenseSha256, notice);
  if (prefix) {
    const original = readFileSync(
      resolve(prefix, "node_modules", name, "LICENSE"),
    );
    assert(license.equals(original), "License differs for " + name);
    const result = await build({
      stdin: {
        contents: "export {" + symbol + "} from " + JSON.stringify(entry),
        resolveDir: prefix,
      },
      minify: true,
      format: "esm",
      platform,
      bundle: true,
      write: false,
      metafile: true,
    });
    assert.equal(result.outputFiles.length, 1);
    assert(
      source.equals(result.outputFiles[0].contents),
      "Rebuild differs for " + name,
    );
    const outside = Object.keys(result.metafile.inputs).filter(
      (key) =>
        key !== "<stdin>" &&
        !key.replaceAll("\\", "/").includes("node_modules/" + name + "/"),
    );
    assert.deepEqual(outside, [], "Unexpected additional sources in " + bundle);
  }
  console.log(
    name,
    row.version,
    row.license,
    prefix ? "rebuilt and verified" : "digests verified",
  );
}
assert.deepEqual(readdirSync(vendor).sort(), files.sort());
