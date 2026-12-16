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

# Babel parser

The standalone JavaScript and TypeScript parser uses @babel/parser 7.28.5 under MIT. Rebuild from the repository root with Node 22+.

```sh
d=$(mktemp -d)
npm install --prefix "$d" --ignore-scripts --no-audit --no-fund --save-exact @babel/parser@7.28.5 esbuild@0.28.2
cat > "$d/build.mjs" <<'JS'
import {build} from 'esbuild'
await build({stdin:{contents:'export {parse} from "@babel/parser"',resolveDir:import.meta.dirname},outfile:'skills/mergeproof/scripts/vendor/babel.mjs',minify:true,format:'esm',platform:'node',bundle:true})
JS
node "$d/build.mjs"
cp "$d/node_modules/@babel/parser/LICENSE" skills/mergeproof/scripts/vendor/LICENSE-babel
```

# GraphQL parser

GraphQL.js 16.15.0 (MIT, see LICENSE-graphql). Rebuild the offline language parser from the project root with Node 22+.

```sh
d=$(mktemp -d)
npm install --prefix "$d" --ignore-scripts --no-audit --no-fund --save-exact graphql@16.15.0 esbuild@0.28.2
cat > "$d/build.mjs" <<'JS'
import {build} from 'esbuild'
await build({stdin:{contents:'export {parse} from "graphql/language/parser.mjs"',resolveDir:import.meta.dirname},outfile:'skills/mergeproof/scripts/vendor/graphql.mjs',minify:true,format:'esm',platform:'node',bundle:true})
JS
node "$d/build.mjs"
cp "$d/node_modules/graphql/LICENSE" skills/mergeproof/scripts/vendor/LICENSE-graphql
```
