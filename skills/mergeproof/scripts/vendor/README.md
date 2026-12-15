# YAML parser

Bundled from yaml 2.9.1 (ISC, see LICENSE-yaml). Bundling keeps the standalone skill usable offline. To reproduce from the project root with Node 22 and npm, use an empty temporary directory.

```sh
d=$(mktemp -d)
npm install --prefix "$d" --ignore-scripts --no-audit --no-fund --save-exact yaml@2.9.1 esbuild@0.28.2
cat > "$d/build.mjs" <<'JS'
import {build} from 'esbuild'
await build({stdin:{contents:'export {parseDocument} from "yaml"',resolveDir:import.meta.dirname},outfile:'skills/mergeproof/scripts/vendor/yaml.mjs',minify:true,format:'esm',platform:'browser',bundle:true})
JS
node "$d/build.mjs"
cp "$d/node_modules/yaml/LICENSE" skills/mergeproof/scripts/vendor/LICENSE-yaml
```
