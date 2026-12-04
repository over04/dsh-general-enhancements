import {readdir, readFile, writeFile} from 'node:fs/promises'
import {dirname, extname, join, relative, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build, type BuildOptions} from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const lib = join(root, 'lib')
const check = process.argv.includes('--check')
const banner = {js: '// Generated from TypeScript by npm run build.'}
const options = {
  absWorkingDir: root, outdir: lib, bundle: true, target:'es2022',
  charset:'utf8', write:false, legalComments:'inline', banner,
} satisfies BuildOptions

// Keep all installed entry and chunk paths stable while sources live by feature.
const hostEntries = {
  index: 'src/host/index.ts',
  contracts: 'src/shared/host.ts',
  'model-wire': 'src/features/model-metrics/model-wire.ts',
  'token-counter': 'src/features/model-metrics/token-counter.ts',
  'tokenizer-worker': 'src/features/model-metrics/tokenizer-worker.ts',
  'ssh-interrupt': 'src/features/tools/ssh-interrupt.ts',
  'tool-interrupt': 'src/features/tools/tool-interrupt.ts',
  'tool-deadline': 'src/features/tools/tool-deadline.ts',
}
const browserEntries = {
  client: 'src/web/index.ts',
  'client.toolpreview': 'src/features/tools/client.toolpreview.ts',
  'client.toolduration': 'src/features/tools/client.toolduration.ts',
  'client.toolgroup': 'src/features/tools/client.toolgroup.ts',
}
const runtimeNames = new Map(Object.entries(hostEntries).map(([name, file]) => [resolve(root, file), name]))
const host = await build({
  ...options, entryPoints: hostEntries, format:'esm', platform:'node', packages:'external',
  plugins: [{name:'stable-host-entries', setup(builder) {
    builder.onResolve({filter:/^\.\.?(?:\/)/}, args => {
      if (!args.importer) return
      const source = resolve(args.resolveDir, args.path)
      const name = runtimeNames.get(extname(source) === '.js' ? source.slice(0, -3) + '.ts' : source)
      if (name) return {path:'./' + name + '.js', external:true}
    })
  }}],
})
const {client, ...chunkEntries} = browserEntries
const browser = await build({...options, entryPoints:{client}, format:'iife', platform:'browser'})
// DSH's chunk loader consumes standalone scripts registered by __ModuleLoader__.
const chunks = await build({...options, entryPoints:chunkEntries, bundle:false, platform:'browser', tsconfigRaw:{}})
const files = new Map([...host.outputFiles, ...browser.outputFiles, ...chunks.outputFiles]
  .map(file => [relative(lib, file.path), file.text]))
const generated = (await readdir(lib)).filter(file => file.endsWith('.js'))
const stale = generated.filter(file => !files.has(file)).map(file => 'orphan: ' + file)
for (const [file, content] of files) {
  const path = join(lib, file)
  if (!check) await writeFile(path, content)
  else if (await readFile(path, 'utf8').catch(() => undefined) !== content) stale.push(file)
}
if (stale.length) throw new Error('Generated artifacts must match the TypeScript source: ' + stale.join(', '))
