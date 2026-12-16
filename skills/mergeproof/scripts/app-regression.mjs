import { segments } from "./data.mjs";

const filenames = new Map([
  ["node", "mergeproof.test.cjs"],
  ["jest", "mergeproof.test.js"],
  ["vitest", "mergeproof.test.js"],
  ["pytest", "test_mergeproof.py"],
  ["unittest", "test_mergeproof.py"],
  ["phpunit", "MergeProofTest.php"],
]);

// Interpolate only a base64 data record. Even pointer segments are untrusted.
export function appTest({ op, left, right }, runner = "node", adapter) {
  const file = filenames.get(runner);
  if (!file) throw Error("Unsupported regression runner");
  const ext = file.split(".").at(-1);
  if (
    adapter !== undefined &&
    (typeof adapter !== "string" ||
      !/^([\w-]+\/)*[\w-]+\.(cjs|py|php)$/.test(adapter) ||
      !adapter.endsWith("." + (ext === "js" ? "cjs" : ext)) ||
      adapter === file)
  )
    throw Error(
      "Expected a relative adapter matching the runner (.cjs, .py or .php)",
    );
  const endpoint = (s) => [s.file, segments(s.pointer)];
  const data = Buffer.from(
    JSON.stringify([endpoint(left), endpoint(right), adapter ?? null]),
  ).toString("base64");
  const args = [data, op, runner, adapter];
  const code =
    ext === "php"
      ? php(...args)
      : ext === "py"
        ? python(...args)
        : javascript(...args);
  return { runner, file, code, adapter };
}

function javascript(data, op, runner, adapter) {
  const predicate = {
    lte: "Number.isSafeInteger(left) && Number.isSafeInteger(right) && left <= right",
    subset:
      "Array.isArray(left) && Array.isArray(right) && left.every(x => typeof x === 'string' && right.includes(x))",
    contains:
      "Array.isArray(left) && typeof right === 'string' && left.includes(right)",
  }[op];
  const node = runner === "node";
  return `${node ? "const test = require('node:test')\nconst assert = require('node:assert/strict')\n" : ""}const fs = require('node:fs')
const [consumer, provider, adapter] = JSON.parse(Buffer.from('${data}', 'base64').toString('utf8'))
function read([file, keys]) {
  let value = JSON.parse(fs.readFileSync(file,'utf8'))
  for (const key of keys) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, key)) throw Error('Missing endpoint')
    value = value[key]
  }
  return value
}
test('merged application accepts the request', () => {
  const left = read(consumer), right = read(provider)
  const compatible = ${predicate}
  ${
    adapter
      ? `const accepted = require('./' + adapter).accepts(${op === "contains" ? "right" : "left"})
  if (typeof accepted !== 'boolean') throw Error('Expected a boolean')
  if (compatible !== accepted) throw Error('Adapter and contract disagree')
  const pass = accepted`
      : "const pass = compatible"
  }
  if (process.env.MERGEPROOF_RECORD === '1') fs.writeFileSync('.mergeproof-result', pass ? 'pass' : 'fail', {flag:'wx'})
  ${node ? "assert.equal(pass, true)" : "expect(pass).toBe(true)"}
})
`;
}
function python(data, op, runner, adapter) {
  const predicate = {
    lte: "type(left) is int and type(right) is int and left <= right",
    subset:
      "isinstance(left, list) and isinstance(right, list) and all(isinstance(x, str) and x in right for x in left)",
    contains:
      "isinstance(left, list) and isinstance(right, str) and right in left",
  }[op];
  const unit = runner === "unittest";
  return `import base64, json, os, runpy, unittest
from pathlib import Path

consumer, provider, adapter = json.loads(base64.b64decode('${data}'))

def read(endpoint):
    file, keys = endpoint
    value = json.loads(Path(file).read_text(encoding="utf-8"))
    for key in keys:
        value = value[int(key) if isinstance(value, list) else key]
    return value

def compatible():
    left, right = read(consumer), read(provider)
    result = ${predicate}
    ${
      adapter
        ? `accepted = runpy.run_path(adapter)["accepts"](${op === "contains" ? "right" : "left"})
    if type(accepted) is not bool:
        raise TypeError("Expected a boolean")
    if result != accepted:
        raise ValueError("Adapter and contract disagree")
    `
        : ""
    }if os.getenv("MERGEPROOF_RECORD") == "1":
        with open(".mergeproof-result", "x") as marker:
            marker.write("pass" if result else "fail")
    return result

${
  unit
    ? `class MergeProofTest(unittest.TestCase):
    def test_merged_request(self):
        self.assertTrue(compatible())`
    : `def test_merged_request():
    assert compatible()`
}
`;
}
function php(data, op, runner, adapter) {
  const predicate = {
    lte: "is_int($left) && is_int($right) && $left <= $right",
    subset:
      "is_array($left) && is_array($right) && count(array_filter($left, fn($x) => !is_string($x) || !in_array($x, $right, true))) === 0",
    contains:
      "is_array($left) && is_string($right) && in_array($right, $left, true)",
  }[op];
  return `<?php
final class MergeProofTest extends PHPUnit\\Framework\\TestCase {
    private function read(array $endpoint) {
        [$file, $keys] = $endpoint;
        $value = json_decode(file_get_contents($file), false, 512, JSON_THROW_ON_ERROR);
        foreach ($keys as $key) {
            $value = is_array($value) ? $value[(int)$key] : $value->{$key};
        }
        return $value;
    }

    public function testMergedRequest(): void {
        [$consumer, $provider, $adapter] = json_decode(base64_decode('${data}'), true, 512, JSON_THROW_ON_ERROR);
        $left = $this->read($consumer);
        $right = $this->read($provider);
        $pass = ${predicate};
        ${
          adapter
            ? `$accepts = require $adapter;
        $accepted = $accepts(${op === "contains" ? "$right" : "$left"});
        if (!is_bool($accepted)) throw new RuntimeException("Expected a boolean");
        if ($pass !== $accepted) throw new RuntimeException("Adapter and contract disagree");
        `
            : ""
        }if (getenv("MERGEPROOF_RECORD") === "1") {
            $marker = fopen(".mergeproof-result", "x");
            fwrite($marker, $pass ? "pass" : "fail");
            fclose($marker);
        }
        self::assertTrue($pass);
    }
}
`;
}
