import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CLI = fileURLToPath(new URL('../src/cli.js', import.meta.url))
const EMAIL = `Subject: Brightmoor Labs: pricing sheet + Thursday call

Hi Jo,

You said onboarding takes three weeks, so I'd suggest a 30-minute call on Thursday to map it.

As promised, here is the pricing sheet: https://example.com/pricing

Who else should join?

Sam`

const run = (args: string[], input?: string) => spawnSync(process.execPath, [CLI, ...args], { input, encoding: 'utf8' })

test('reads a file and prints a text grade', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fueg-'))
  const file = join(dir, 'email.txt')
  writeFileSync(file, EMAIL)
  const r = run([file])
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /^Score: 100\/100\. Ready to send\./)
})

test('reads stdin and prints JSON', () => {
  const r = run(['--json'], EMAIL)
  assert.equal(r.status, 0, r.stderr)
  const out = JSON.parse(r.stdout)
  assert.equal(out.score, 100)
  assert.equal(out.checks.length, 8)
})

test('--subject overrides the Subject: line', () => {
  const r = run(['--json', '--subject', 'Following up'], EMAIL)
  const out = JSON.parse(r.stdout)
  assert.equal(out.checks.find((c: { id: string }) => c.id === 'subject').pass, false)
})

test('an unknown option exits 2 with usage', () => {
  const r = run(['--nope'], '')
  assert.equal(r.status, 2)
  assert.match(r.stderr, /Usage:/)
})
