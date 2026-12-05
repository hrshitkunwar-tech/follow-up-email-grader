#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { formatText, gradeFollowUp, splitEmail } from './index.js'

const USAGE = `Usage: follow-up-email-grader [file] [--subject "text"] [--json]

Grades a sales follow-up email. Reads the email from [file], or from stdin
when no file is given or the file is "-".

The subject comes from --subject, or from a first line starting "Subject:".

Options:
  --subject <text>  subject line (overrides a "Subject:" line in the input)
  --json            print the full result as JSON
  -h, --help        show this help
`

/** Parsed command-line options. */
interface CliOptions {
  file: string | null
  subject: string | null
  json: boolean
  help: boolean
}

/**
 * Parse command-line arguments.
 * @param argv arguments after the node binary and script path
 */
function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = { file: null, subject: null, json: false, help: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--json') opts.json = true
    else if (a === '-h' || a === '--help') opts.help = true
    else if (a === '--subject') {
      const v = argv[++i]
      if (v === undefined) throw new Error('--subject needs a value')
      opts.subject = v
    } else if (a.startsWith('--subject=')) opts.subject = a.slice('--subject='.length)
    else if (a.startsWith('-') && a !== '-') throw new Error(`Unknown option: ${a}`)
    else if (opts.file === null) opts.file = a
    else throw new Error(`Unexpected argument: ${a}`)
  }
  return opts
}

function main(): void {
  let opts: CliOptions
  try {
    opts = parseArgs(process.argv.slice(2))
  } catch (e) {
    process.stderr.write(`${(e as Error).message}\n\n${USAGE}`)
    process.exit(2)
  }
  if (opts.help) {
    process.stdout.write(USAGE)
    return
  }
  if (opts.file === null && process.stdin.isTTY) {
    process.stderr.write(USAGE)
    process.exit(2)
  }
  let raw: string
  try {
    raw = readFileSync(opts.file === null || opts.file === '-' ? 0 : opts.file, 'utf8')
  } catch (e) {
    process.stderr.write(`Cannot read ${opts.file ?? 'stdin'}: ${(e as Error).message}\n`)
    process.exit(1)
  }
  const parts = splitEmail(raw)
  const result = gradeFollowUp(opts.subject ?? parts.subject, parts.body)
  process.stdout.write(opts.json ? `${JSON.stringify(result, null, 2)}\n` : `${formatText(result)}\n`)
}

main()
