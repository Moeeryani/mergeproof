// Compare a statically known call shape to a function definition. Dynamic
// *args and **kwargs expansions are excluded during syntax extraction.
export function mismatch(def, call) {
  const { argc, keywords = [] } = call;
  if (!def.signature)
    return argc < def.required ? "missing positional argument" : null;
  const { positional, posOnly, varargs, kwargs, keywordOnly, mandatory } =
    def.signature;
  if (!varargs && argc > positional.length)
    return "too many positional arguments";
  const provided = new Set(positional.slice(0, argc));
  for (const key of keywords) {
    const i = positional.indexOf(key);
    if (i >= posOnly || keywordOnly.includes(key)) {
      if (provided.has(key)) return "multiple values for " + key;
      provided.add(key);
    } else if (!kwargs) return "unexpected keyword " + key;
  }
  for (const name of positional.slice(0, def.required))
    if (!provided.has(name)) return "missing argument " + name;
  for (const name of mandatory)
    if (!provided.has(name)) return "missing keyword-only argument " + name;
  return null;
}
