#!/usr/bin/env node
// SPDX-License-Identifier: CECILL-2.1
// Move one pin of public-packages.v1.json to a published version:
//   node scripts/pin-public-package.mjs <key> <version> [--generated <dir>]
// Reads the registry, the tag of the owner repository and, for the packages with browser files, the
// files and the receipt of its GitHub release. The projection rule of the current pin is kept: a
// package file left out now stays left out, a new one is added. A pin Web builds itself (dagml-data)
// needs --generated, the directory of the web-target files built with the recipe of the pin.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const target = join(dirname(fileURLToPath(import.meta.url)), 'public-packages.v1.json')
const pins = JSON.parse(readFileSync(target, 'utf8'))
const [key, version, flag, generated] = process.argv.slice(2)
const pin = pins[key]
if (!pin || !/^\d+\.\d+\.\d+$/.test(version ?? '') || (flag && flag !== '--generated')) {
  throw new Error(`Usage: pin-public-package.mjs <${Object.keys(pins).join('|')}> <version> [--generated <dir>]`)
}
if (pin.build && !generated) throw new Error(`${key} is built by Web: pass --generated <dir>`)
const digest = (algorithm, bytes, encoding = 'hex') => createHash(algorithm).update(bytes).digest(encoding)
const fact = (bytes) => ({ size: bytes.length, sha256: digest('sha256', bytes) })
async function get(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`)
  return Buffer.from(await response.arrayBuffer())
}
const json = async (url) => JSON.parse(await get(url))
const temporary = mkdtempSync(join(tmpdir(), 'web-pin-'))
/** Registry identity of a version and its files by package path. */
async function published(wanted) {
  const metadataUrl = pin.registry.metadata_url.replace(/[^/]+$/, wanted)
  const { dist } = await json(metadataUrl)
  const bytes = await get(dist.tarball)
  if (`sha512-${digest('sha512', bytes, 'base64')}` !== dist.integrity || digest('sha1', bytes) !== dist.shasum) throw new Error(`Registry integrity differs: ${dist.tarball}`)
  const archive = join(temporary, `${wanted}.tgz`)
  writeFileSync(archive, bytes)
  const names = execFileSync('tar', ['-tzf', archive], { encoding: 'utf8' }).trim().split('\n').filter((name) => !name.endsWith('/'))
  if (names.some((name) => !name.startsWith('package/') || name.split('/').includes('..'))) throw new Error('Unexpected archive layout')
  execFileSync('tar', ['-xzf', archive, '-C', temporary])
  const files = new Map(names.map((name) => [name.slice('package/'.length), readFileSync(join(temporary, name))]))
  rmSync(join(temporary, 'package'), { recursive: true })
  return { files, registry: { metadata_url: metadataUrl, tarball_url: dist.tarball, ...fact(bytes), sha1: dist.shasum, integrity: dist.integrity } }
}

try {
  const before = await published(pin.version)
  const after = version === pin.version ? before : await published(version)
  const projected = new Set(Object.values(pin.projection))
  const prefix = Object.entries(pin.projection).some(([name, source]) => source === `dist/${name}`) ? 'dist/' : ''
  const projection = Object.fromEntries([...after.files.keys()]
    .filter((source) => projected.has(source) || !before.files.has(source))
    .map((source) => [source.startsWith(prefix) ? source.slice(prefix.length) : source, source]))

  const { owner, repo } = /github\.com\/(?<owner>[^/]+)\/(?<repo>[^/]+)$/.exec(pin.source.repository).groups
  const { sha, commit } = await json(`https://api.github.com/repos/${owner}/${repo}/commits/v${version}`)
  const raw = (path) => get(`https://raw.githubusercontent.com/${owner}/${repo}/${sha}/${path}`)
  const files = {}
  for (const [name, source] of Object.entries(projection)) {
    let body = after.files.get(source)
    if (name === 'package.json' && pin.package_type_normalization) {
      body = Buffer.from(JSON.stringify({ ...JSON.parse(body), type: pin.package_type_normalization }, null, 2) + '\n')
    }
    files[name] = fact(body)
  }
  for (const [name, { source_path }] of Object.entries(pin.source_files)) {
    files[name] = fact(await raw(source_path))
    pin.source_files[name] = { source_path, ...files[name] }
  }
  if (pin.browser_files) {
    const receiptUrl = pin.browser_deployment.receipt_url.replace(`/v${pin.version}/`, `/v${version}/`)
    const receipt = await json(receiptUrl)
    if (receipt.version !== version || receipt.source_commit !== sha) throw new Error(`Browser receipt names another source: ${receiptUrl}`)
    pin.browser_files = {}
    for (const [name, { url, size, sha256 }] of Object.entries(receipt.files)) {
      files[name] = fact(await get(url))
      if (files[name].size !== size || files[name].sha256 !== sha256) throw new Error(`Browser file differs from its receipt: ${name}`)
      pin.browser_files[name] = { url, ...files[name] }
      delete projection[name]
    }
    pin.browser_deployment = { ...pin.browser_deployment, receipt_url: receiptUrl, build: receipt.build, ...(pin.browser_deployment.version && { version }) }
  }
  if (pin.build) {
    pin.build.lock_sha256 = digest('sha256', await raw('Cargo.lock'))
    for (const name of readdirSync(generated)) if (!files[name] && name !== '.gitignore') files[name] = fact(readFileSync(join(generated, name)))
  }
  Object.assign(pin, { version, source: { ...pin.source, commit: sha, tree: commit.tree.sha, ...(pin.source.tag && { tag: `v${version}` }) }, registry: after.registry, projection, files })
  writeFileSync(target, JSON.stringify(pins, null, 2) + '\n')
  console.log(`${pin.package}@${version}: ${Object.keys(files).length} files pinned${key === 'methods' ? '; set "abi" by hand' : ''}${pin.runtime_catalog ? '; set "runtime_catalog" by hand' : ''}`)
} finally { rmSync(temporary, { recursive: true, force: true }) }
