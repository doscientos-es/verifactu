import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

const entry = new URL('../dist/index.js', import.meta.url)
const source = await readFile(entry, 'utf8')
assert.ok(!source.includes('libxmljs2'), 'The package must not load a native XML addon')
const esm = await import(entry.href)
const cjs = createRequire(import.meta.url)('../dist/index.cjs')
assert.deepEqual(Object.keys(esm).sort(), Object.keys(cjs).sort())
for (const name of ['durable', 'errors', 'nif']) {
  const esmSubpath = await import(new URL(`../dist/${name}.js`, import.meta.url).href)
  const cjsSubpath = createRequire(import.meta.url)(`../dist/${name}.cjs`)
  assert.deepEqual(Object.keys(esmSubpath).sort(), Object.keys(cjsSubpath).sort())
}
for (const runtime of [esm, cjs]) {
  const result = await runtime.validateVerifactuXsd('<invalid/>')
  assert.equal(result.valid, false)
  assert.ok(result.errors.some(({ message }) => message.includes('No matching global declaration')))
}
console.log('Verified ESM/CJS entrypoints and packaged AEAT schema imports through WASM.')
