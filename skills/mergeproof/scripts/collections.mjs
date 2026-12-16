import { posix as path } from "node:path";
// Check identifier collisions when independent branches create or change records
// into the same collection. Only flag a new pair absent in both parents.
export function checkCollections(r, files, doc, preload, eligible) {
  const added = (paths) =>
    paths.filter(
      (f) =>
        eligible(f) &&
        files(r.tree).has(f) &&
        !/(^|\/)package(-lock)?\.json$/.test(f),
    );
  const l = added(r.targetChanges),
    rr = added(r.sourceChanges);
  const dirs = new Set(l.map((f) => path.dirname(f)));
  const common = new Set(
    rr.map((f) => path.dirname(f)).filter((d) => dirs.has(d)),
  );
  if (!common.size) return;
  const paths = [...new Set([...l, ...rr])].filter((f) =>
    common.has(path.dirname(f)),
  );
  if (paths.length > 3000) {
    r.gaps.push("Identifier scan limited to 3,000 documents.");
    paths.length = 3000;
  }
  for (const ref of [r.base, r.target, r.source, r.tree]) preload(ref, paths);
  const index = new Map();
  let pairs = 0;
  for (const file of paths) {
    const obj = doc(r.tree, file);
    if (!obj || Array.isArray(obj)) continue;
    for (const key of [
      "id",
      "sku",
      "slug",
      "code",
      "shortName",
      "name",
      "chainId",
    ]) {
      const v = obj[key];
      if ((typeof v !== "string" && !Number.isSafeInteger(v)) || v === "")
        continue;
      const left = doc(r.target, file)?.[key] === v,
        right = doc(r.source, file)?.[key] === v;
      if (left === right || doc(r.base, file)?.[key] === v) continue;
      const signature = JSON.stringify([path.dirname(file), key, v]);
      if (!index.has(signature)) index.set(signature, [[], []]);
      const owners = index.get(signature);
      owners[Number(left)].push(file);
      for (const other of owners[Number(!left)]) {
        if (++pairs > 500) {
          r.gaps.push("Identifier evidence limited to 500 conflicting pairs.");
          return;
        }
        r.findings.push({
          level: "review",
          rule: "identifier-collision",
          file,
          other,
          origin: "combined-only",
          field: key,
          states: {
            base: "absent",
            target: "one",
            source: "one",
            candidate: "duplicate",
          },
          message:
            "Both branches independently introduce the same " +
            key +
            " in this file and " +
            other +
            ". Confirm uniqueness requirements.",
        });
        r.edges.push({ from: file, to: other, kind: "shared " + key });
      }
    }
  }
}
