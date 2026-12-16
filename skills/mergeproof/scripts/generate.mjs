import { segments } from "./data.mjs";
// Generate independent assertions for explicit integer limits in the target
// policy. Read tracked HEAD blobs, never resolve working-tree symlinks.
export function contractTest(report, output) {
  if (!report.tree || !report.probes?.length)
    throw Error("A resolved candidate and declared limit rules are required");
  const cases = report.probes.map(({ id, left, right, op }) => {
    if (op !== "lte")
      throw Error("Only declared lte rules are supported by --contract-test");
    const input = ({ file, pointer, selectors }) => {
      if (
        !/^[a-zA-Z0-9_./-]+\.json$/i.test(file) ||
        file.split("/").some((x) => !x || x === "." || x === "..") ||
        selectors?.length
      )
        throw Error("Expected simple JSON paths without selectors");
      return [file, segments(pointer)];
    };
    return [id, input(left), input(right)];
  });
  const encoded = JSON.stringify(JSON.stringify(cases));
  if (output.endsWith(".py"))
    return `# Run pytest from the repository root after committing the candidate.
import json
import subprocess

CASES = json.loads(${encoded})

def read(endpoint):
    path, keys = endpoint
    data = subprocess.check_output(["git", "cat-file", "blob", "HEAD:" + path])
    value = json.loads(data.decode("utf-8-sig"))
    for key in keys:
        if isinstance(value, list):
            assert key.isascii() and key.isdigit() and str(int(key)) == key
            value = value[int(key)]
        else:
            assert isinstance(value, dict)
            value = value[key]
    assert type(value) is int and abs(value) <= 9007199254740991
    return value

def test_mergeproof_limits():
    for name, left, right in CASES:
        assert read(left) <= read(right), name
`;
  if (!output.endsWith(".mjs")) throw Error("Use a .py or .mjs output file");
  return `// Run node --test from the repository root after committing the candidate.
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const cases=JSON.parse(${encoded})
function read([file,keys]){
 const raw=execFileSync('git',['cat-file','blob','HEAD:'+file],{encoding:'utf8',maxBuffer:4000000})
 let value=JSON.parse(raw.replace(/^\\uFEFF/,''))
 for(const key of keys){
  assert.ok(value && typeof value==='object' && Object.hasOwn(value,key))
  if(Array.isArray(value))assert.match(key,/^(0|[1-9]\\d*)$/)
  value=value[key]
 }
 assert.ok(Number.isSafeInteger(value))
 return value
}
for(const [name,left,right] of cases)test(name,()=>assert.ok(read(left)<=read(right)))
`;
}
