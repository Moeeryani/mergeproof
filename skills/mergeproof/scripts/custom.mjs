import { parseData, lookup } from "./data.mjs";
// Only the embedding process supplies executable functions. Never import a
// checker from any Git revision or load plugins named by repository policy.
export function customChecks(report, store, checks) {
  if (!Array.isArray(checks) || checks.length > 100)
    throw Error("Expected up to 100 trusted checks");
  const ids = new Set();
  for (const { id, inputs, test } of checks) {
    if (
      typeof id !== "string" ||
      !/^[-a-z0-9_]{1,80}$/i.test(id) ||
      ids.has(id) ||
      typeof test !== "function" ||
      !Array.isArray(inputs) ||
      !inputs.length ||
      inputs.length > 50
    )
      throw Error("Invalid custom check");
    ids.add(id);
    for (const input of inputs) {
      if (
        typeof input?.file !== "string" ||
        !/\.(?:json|ya?ml)$/i.test(input.file) ||
        typeof input.pointer !== "string"
      )
        throw Error("Invalid custom input");
    }
    const states = {};
    for (const [name, ref] of Object.entries({
      base: report.base,
      target: report.target,
      source: report.source,
      candidate: report.tree,
    })) {
      try {
        const data = inputs.map((x) =>
          store.files(ref).has(x.file)
            ? lookup(
                parseData(x.file, store.read(ref, x.file)),
                x.pointer,
                x.selectors,
              )
            : undefined,
        );
        if (data.includes(undefined)) {
          states[name] = "missing";
          continue;
        }
        const value = test(data);
        if (value !== true && value !== false) throw Error("Expected boolean");
        states[name] = value ? "pass" : "fail";
      } catch {
        states[name] = "unknown";
        report.gaps.push(
          "Custom check " + id + " could not evaluate " + name + ".",
        );
      }
    }
    report.probes ??= [];
    report.probes.push({ id: "custom/" + id, op: "custom", states, inputs });
    for (const x of inputs.slice(1))
      report.edges.push({
        from: inputs[0].file,
        to: x.file,
        kind: "custom/" + id,
      });
    if (["fail", "missing"].includes(states.candidate))
      report.findings.push({
        rule: "custom/" + id,
        file: inputs[0].file,
        states,
        level: states.target === "pass" ? "break" : "review",
        origin:
          states.target === "pass" && states.source === "pass"
            ? "combined-only"
            : states.target !== "pass"
              ? "unverified"
              : states.source === "fail"
                ? "incoming"
                : "unverified",
        message:
          "Custom check " +
          id +
          " returned " +
          states.candidate +
          " on the candidate.",
      });
  }
}
