// The release matrix includes a dependency-sensitive comparison. Sharing an
// optional image with a plain runner would invalidate the baseline.
export function runnerImages(env) {
  const images = new Map();
  for (const key of [
    "MP_NODE", "MP_UNITTEST", "MP_JEST", "MP_VITEST", "MP_PYTEST", "MP_PHPUNIT",
  ]) {
    const id = env[key];
    if (!/^sha256:[a-f0-9]{64}$/.test(id ?? ""))
      throw Error("Set " + key + " to a reviewed local image ID");
    const previous = images.get(id);
    if (previous && !(previous === "MP_JEST" && key === "MP_VITEST"))
      throw Error(previous + " and " + key + " must use distinct images");
    images.set(id, key);
  }
  return images.keys();
}
