import {readdir, readFile, writeFile} from 'node:fs/promises'
import {dirname, join, relative, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build, transform} from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const check = process.argv.includes('--check')
const sourceRoot = join(root, 'src')
const lib = join(root, 'lib')
const banner = '// Generated from TypeScript by npm run build.\n'
const files = new Map<string, string>()
const browser = await build({
  entryPoints: [join(sourceRoot, 'client', 'client.ts')],
  absWorkingDir: root,
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  charset: 'utf8',
  write: false,
  legalComments: 'inline',
})
files.set('client.js', banner + browser.outputFiles[0].text)
for (const layer of ['host', 'model', 'client/features/tools']) {
  for (const file of (await readdir(join(sourceRoot, layer))).sort()) {
    if (!file.endsWith('.ts') || file.endsWith('.d.ts') ||
      (layer.startsWith('client/') && !file.startsWith('client.'))) continue
    const filename = join(sourceRoot, layer, file)
    const input = await readFile(filename, 'utf8')
    const runtime = await transform(input, {
      sourcefile: relative(root, filename),
      loader: 'ts',
      target: 'es2022',
      charset: 'utf8',
      legalComments: 'inline',
    })
    // The package has a fixed, flat public JS layout; source files are
    // organised in layers, so cross-layer sibling imports flatten here.
    const output = runtime.code.replace(/(\bfrom\s+["'])\.\.\/(?:host|model)\//g, '$1./')
    files.set(file.replace(/\.ts$/, '.js'), banner + output)
  }
}
const generated = (await readdir(lib)).filter(file => file.endsWith('.js'))
const stale = generated.filter(file => !files.has(file)).map(file => 'orphan: ' + file)
for (const [file, content] of files) {
  const path = join(lib, file)
  if (!check) {
    await writeFile(path, content)
    continue
  }
  if (await readFile(path, 'utf8').catch(() => undefined) !== content) stale.push(file)
}
if (stale.length) throw new Error('Generated artifacts must match the TypeScript source: ' + stale.join(', '))
