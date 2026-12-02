import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const START_DEV = '68386c1160e2553dcdab7e248c2cfa2d294fea66'
const BASELINE = [0, 1, 0]
const LEGACY_PREFIX = 'refs/tags/dsh-dist/v'
const DIST = 'refs/heads/dist'
const TRACKING_DIST = 'refs/remotes/origin/dist'
const CATALOG = 'dsh-distributions.json'
const OID = /^[a-f0-9]{40}$/
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-dev\.([1-9]\d*))?$/
const MANIFEST = 'package.json'
const LOCK = 'package-lock.json'
const RUNTIME = ['lib/index.js', 'lib/client.js', 'cordis.patch.yml', MANIFEST, LOCK]
const IDENTITY = {
  GIT_AUTHOR_NAME: 'github-actions[bot]',
  GIT_AUTHOR_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com',
  GIT_COMMITTER_NAME: 'github-actions[bot]',
  GIT_COMMITTER_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com',
}

function readVersion(version) {
  const parts = VERSION.exec(version)?.slice(1).map(value => value === undefined ? undefined : Number(value))
  if (!parts || parts.some(part => part !== undefined && !Number.isSafeInteger(part))) {
    throw Error('Invalid distribution version: ' + version)
  }
  return { base: parts.slice(0, 3), preview: parts[3] }
}

function compareBase(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return Math.sign(a[i] - b[i])
  return 0
}

function nextNumber(number) {
  if (!Number.isSafeInteger(number + 1)) throw Error('Version component out of range')
  return number + 1
}

export function publish({ cwd = process.cwd(), devBase = START_DEV, allowStable = false, approvedSource, log = console.log } = {}) {
  const git = (args, { env = {}, input } = {}) =>
    execFileSync('git', args, { cwd, env: { ...process.env, ...env }, input, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).trimEnd()
  const read = (commit, file) => JSON.parse(git(['show', commit + ':' + file]))
  const lines = value => value ? value.split('\n') : []
  const chain = ref => lines(git(['rev-list', '--first-parent', '--reverse', ref]))
  const findStart = (ordered, start) => {
    const index = ordered.indexOf(start)
    if (index < 0) throw Error('Publication base no longer on source first-parent history: ' + start)
    return index + 1
  }

  git(['fetch', '--no-tags', 'origin', 'refs/heads/dev:refs/remotes/origin/dev', 'refs/heads/main:refs/remotes/origin/main'])
  const remoteTip = git(['ls-remote', '--heads', 'origin', DIST]).split(/\s+/)[0]
  if (remoteTip) git(['fetch', '--no-tags', 'origin', DIST + ':' + TRACKING_DIST])
  let dist = remoteTip ? git(['rev-parse', TRACKING_DIST]) : ''
  const oldReleases = dist ? read(dist, CATALOG) : null
  if (oldReleases !== null && (oldReleases.format !== 1 || !Array.isArray(oldReleases.releases))) {
    throw Error('Invalid DSH distribution catalog')
  }
  // One-time import; the existing package objects (not just their code) are
  // kept reachable through the permanent dist branch before removing tags.
  if (!dist) git(['fetch','--no-tags','origin',LEGACY_PREFIX + '*:' + LEGACY_PREFIX + '*'])
  const main = chain('refs/remotes/origin/main')
  const dev = chain('refs/remotes/origin/dev')
  const firstDevIndex = findStart(dev, devBase)
  const mainSources = new Set(main)
  const devSources = new Set(dev.slice(firstDevIndex))
  const records = []
  const publishedByChannel = { main: new Set(), dev: new Set() }

  const existing = oldReleases?.releases ?? lines(git(['for-each-ref',
    '--format=%(refname) %(objecttype) %(objectname)', LEGACY_PREFIX.slice(0, -1)])).map(line => {
    const [ref, type, commit] = line.split(' ')
    if (!ref.startsWith(LEGACY_PREFIX) || type !== 'commit') throw Error('Invalid legacy release: ' + ref)
    return { version: ref.slice(LEGACY_PREFIX.length), commit }
  })
  const seenVersions = new Set()
  for (const { version, commit: releaseCommit, source: recordedSource } of existing) {
    const parsed = readVersion(version)
    if (seenVersions.has(version) || !OID.test(releaseCommit)) throw Error('Invalid catalog entry: ' + version)
    seenVersions.add(version)
    if (dist) git(['merge-base', '--is-ancestor', releaseCommit, dist])
    const channel = parsed.preview === undefined ? 'main' : 'dev'
    const parents = git(['show', '-s', '--format=%P', releaseCommit]).split(' ')
    const source = parents[0]
    if (parents.length !== 1 || (dist && recordedSource !== source) ||
      !(channel === 'main' ? mainSources : devSources).has(source)) {
      throw Error('Invalid or orphaned distribution lineage: ' + version)
    }
    const lock = read(releaseCommit, LOCK)
    if (read(releaseCommit, MANIFEST).version !== version || lock.version !== version || lock.packages?.['']?.version !== version) {
      throw Error('Distribution package version mismatch: ' + version)
    }
    if (publishedByChannel[channel].has(source)) throw Error('Duplicated distribution source: ' + source)
    publishedByChannel[channel].add(source)
    records.push({ ...parsed, source, version, channel, releaseCommit })
  }

  function saveCatalog(keepReachable) {
    const releases = records.map(({version, source, releaseCommit}) => ({version, source, commit:releaseCommit}))
    const env = IDENTITY
    const blob = git(['hash-object', '-w', '--stdin'], {input:JSON.stringify({format:1,releases}, null, 2) + '\n', env})
    const tree = git(['mktree'], {input:'100644 blob ' + blob + '\t' + CATALOG + '\n', env})
    const parents = [...new Set([dist, ...keepReachable].filter(Boolean))].flatMap(parent => ['-p', parent])
    const next = git(['commit-tree', tree, ...parents], {env, input:'Update DSH distribution catalog\n'})
    git(['push', 'origin', next + ':' + DIST])
    dist = next
  }
  if (!dist) saveCatalog(records.map(row => row.releaseCommit))

  const hasRuntime = source => {
    const paths = new Set(lines(git(['ls-tree', '-r', '--name-only', source, '--', ...RUNTIME])))
    return RUNTIME.every(path => paths.has(path))
  }
  const runtimeFingerprint = source => {
    const manifest = read(source, MANIFEST)
    const lock = read(source, LOCK)
    if (!lock.packages?.['']) throw Error('Missing root lockfile metadata: ' + source)
    delete manifest.version
    delete lock.version
    delete lock.packages[''].version
    return JSON.stringify([manifest, lock, git(['ls-tree', '-r', source, '--', 'lib', 'cordis.patch.yml', 'icon.svg', 'locale'])])
  }
  const published = []
  function artifact(source, version, channel) {
    const temporary = mkdtempSync(join(tmpdir(), 'dsh-dist-index-'))
    try {
      const env = { GIT_INDEX_FILE: join(temporary, 'index'), ...IDENTITY }
      const manifest = read(source, MANIFEST)
      const lock = read(source, LOCK)
      if (!lock.packages?.['']) throw Error('Missing root lockfile metadata: ' + source)
      manifest.version = lock.version = lock.packages[''].version = version
      git(['read-tree', source], { env })
      for (const [file, contents] of [[MANIFEST, manifest], [LOCK, lock]]) {
        const blob = git(['hash-object', '-w', '--stdin'], { input: JSON.stringify(contents, null, 2) + '\n', env })
        git(['update-index', '--cacheinfo', '100644,' + blob + ',' + file], { env })
      }
      const tree = git(['write-tree'], { env })
      const releaseCommit = git(['commit-tree', tree, '-p', source], {
        env, input: 'Publish DSH ' + version + '\n\nSource: ' + source + '\nChannel: ' + channel + '\n',
      })
      const row = { ...readVersion(version), source, version, channel, releaseCommit }
      records.push(row)
      saveCatalog([releaseCommit])
      publishedByChannel[channel].add(source)
      published.push(row)
      log(version + ': ' + releaseCommit + ' <- ' + source)
    } finally {
      rmSync(temporary, { recursive: true, force: true })
    }
  }

  const stable = records.filter(row => row.channel === 'main').sort((a, b) => compareBase(b.base, a.base))[0]
  let nextStable = stable ? [stable.base[0], stable.base[1], nextNumber(stable.base[2])] : BASELINE
  if (allowStable) {
    // A single explicit approval promotes only the current main snapshot,
    // never a backlog of commits that have not been approved for release.
    const source = main.at(-1)
    if (approvedSource && approvedSource !== source) throw Error('Main changed since approval; dispatch again for the current commit')
    if (hasRuntime(source) && (!stable || runtimeFingerprint(source) !== runtimeFingerprint(stable.source))) {
      artifact(source, nextStable.join('.'), 'main')
      nextStable = [nextStable[0], nextStable[1], nextNumber(nextStable[2])]
    }
  }

  let preview = records.reduce((previous, row) =>
    row.channel === 'dev' && compareBase(row.base, nextStable) === 0 ? Math.max(previous, row.preview) : previous, 0)
  const baseline = dev[firstDevIndex - 1]
  let priorRuntime = hasRuntime(baseline) ? runtimeFingerprint(baseline) : undefined
  for (const source of dev.slice(firstDevIndex)) {
    if (!hasRuntime(source)) continue
    const fingerprint = runtimeFingerprint(source)
    const changed = fingerprint !== priorRuntime
    priorRuntime = fingerprint
    if (!changed || publishedByChannel.dev.has(source)) continue
    preview = nextNumber(preview)
    artifact(source, nextStable.join('.') + '-dev.' + preview, 'dev')
  }
  return published
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) publish()
