/** Local, model-free npm fixtures for the official plugin manager. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import manifestInfo from '../../package.json' with { type: 'json' }

export const updateNames = ['dge-fixture-good', 'dge-fixture-rollback']
const versions = ['1.0.0', '1.1.0']
// pnpm may revalidate the installed extension’s locked dependencies when the
// fixture registry changes. Leave those checks intact at the official registry.
const upstream = new Set(['@huggingface/tokenizers','js-tiktoken','base64-js'])

export async function makeLocalRegistry(dir, baseURL) {
  const packets = new Map()
  for (const name of updateNames) {
    const artifacts = new Map()
    for (const version of versions) {
      const root = join(dir,'packages',name,version), pkg = join(root,'package')
      await mkdir(pkg,{recursive:true})
      const manifest = {name,version,type:'module',main:'./index.js',exports:{'.':'./index.js'},
        description:'Local DSH plugin update validation fixture',
        engines:{dsh:manifestInfo.engines.dsh},dsh:{bundle:{patch:'./cordis.patch.yml'}}}
      await writeFile(join(pkg,'package.json'),JSON.stringify(manifest))
      await writeFile(join(pkg,'cordis.patch.yml'),'- insert:\n    - id: '+name+'\n      name: '+name+'\n')
      await writeFile(join(pkg,'index.js'),name.endsWith('rollback') && version === '1.1.0'
        ? "export function apply() { throw new Error('Intentional update fixture activation failure') }\n"
        : 'export function apply() {}\n')
      const file = join(root,'package.tgz')
      const pack = spawnSync('tar',['-czf',file,'-C',root,'package'],{encoding:'utf8'})
      assert.equal(pack.status,0,pack.stderr)
      const bytes = await readFile(file)
      const dist = {tarball:baseURL+name+'/-/'+version+'.tgz',
        integrity:'sha512-'+createHash('sha512').update(bytes).digest('base64')}
      artifacts.set(version,{manifest:{...manifest,dist},bytes})
    }
    packets.set(name,artifacts)
  }
  let published = false
  const downloads = new Set()
  const counts = new Map()
  let hold
  return {
    downloads, counts,
    pause(name, version) {
      let arrived, resume
      const reached = new Promise(resolve => {arrived = resolve})
      const until = new Promise(resolve => {resume = resolve})
      hold = {id:name+'@'+version, arrived, until}
      return {reached, release:resume}
    },
    publish() { published = true },
    serve(req,res) {
      const parts = new URL(req.url,baseURL).pathname.split('/').slice(1).map(decodeURIComponent)
      if (parts[0]?.startsWith('@') && !parts[0].includes('/') && parts[1]) parts.splice(0,2,parts[0]+'/'+parts[1])
      const [name,op,file] = parts
      if (upstream.has(name) && !op) {
        res.writeHead(307,{location:'https://registry.npmjs.org/'+encodeURIComponent(name)}).end()
        return
      }
      const artifacts = packets.get(name)
      if (!artifacts) { res.writeHead(404).end(); return }
      const available = versions.slice(0,published ? 2 : 1)
      if (op === '-' && file) {
        const version = file.replace(/\.tgz$/, '')
        if (!available.includes(version)) {res.writeHead(404).end(); return}
        const id = name+'@'+version
        downloads.add(id)
        counts.set(id,(counts.get(id) ?? 0)+1)
        const send = () => {
          if (!res.destroyed) res.writeHead(200,{'content-type':'application/octet-stream'}).end(artifacts.get(version).bytes)
        }
        if (hold?.id === id) {
          hold.arrived()
          void hold.until.then(send)
        } else send()
      } else if (!op || available.includes(op)) {
        const body = op ? artifacts.get(op).manifest : {
          name, 'dist-tags':{latest:available.at(-1)},
          versions:Object.fromEntries(available.map(version => [version,artifacts.get(version).manifest])),
          time:Object.fromEntries(available.map((version,i) => [version,'2020-01-0'+(i+1)+'T00:00:00Z'])),
        }
        res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'}).end(JSON.stringify(body))
      } else res.writeHead(404).end()
    },
  }
}
