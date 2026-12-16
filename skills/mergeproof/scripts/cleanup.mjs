import { rmSync } from "node:fs";

// A Windows process can briefly retain its working directory after exit.
// Node 20 can return EBUSY before recursive removal enters its retry loop.
export function removeTemp(dir, remove = rmSync) {
  for (let attempt = 0; ; attempt++) {
    try {
      return remove(dir, { recursive: true, force: true });
    } catch (error) {
      if (
        attempt >= 5 ||
        !["EBUSY", "EPERM", "ENOTEMPTY"].includes(error.code)
      )
        throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100 * (attempt + 1));
    }
  }
}
