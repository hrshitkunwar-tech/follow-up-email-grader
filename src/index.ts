/**
 * follow-up-email-grader: scores a sales follow-up email (the one sent after a
 * call) against eight rule-based checks. No model and no network: every point
 * comes from a check in `gradeFollowUp` that you can read and reproduce by hand.
 *
 * The checks read the body sentence by sentence. A next step and its day must
 * sit in the same sentence, a thank-you line is never a next step, and "here
 * is what I heard" is not a delivery. An earlier, word-anywhere version passed
 * "Thanks for the call today. Happy to chat more. Here is what I think: your
 * team is great." with 90 out of 100: "today" counted as a date, "chat" as a
 * next step, "here is" as the thing promised and "your team" as a recap.
 */

/** One rule applied to an email, with its result. */
export interface GradeCheck {
  id: string
  label: string
  /** Points this check is worth when it passes. */
  weight: number
  pass: boolean
  /** What we found, in one line. */
  detail: string
  /** What to change when it fails. */
  fix: string
}

/** The score out of 100, every check, and the body word count. */
export interface GradeResult {
  score: number
  checks: GradeCheck[]
  words: number
}

const URL_RE = /https?:\/\/\S+/gi
const WEEKDAYS = /\b(mon|tues|wednes|thurs|fri|satur|sun)day\b/i
const DATE_WORDS =
  /\b(today|tomorrow|tonight|this week|next week|end of (the )?(day|week)|eod|eow|\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}|\d{1,2}[/.-]\d{1,2}|\d{1,2}(:\d{2})?\s?(am|pm))\b/i
/** A meeting or a decision: the kind of next step a buyer can say yes to. */
const NEXT_STEP =
  /\b(next step|walkthrough|walk[- ]through|call|meeting|meet|demo|review|session|workshop|kick[- ]?off|sync|catch[- ]up|chat|talk|connect|pilot|trial|sign[- ]?off)\b/i
/** A line that looks back at the call. It may name a day ("thanks for today") without proposing anything. */
const THANKS = /^(thanks|thank you|many thanks|great|good|lovely|nice|it was|appreciate|i appreciate|enjoyed|i enjoyed)\b/i
/** Something actually handed over: a link, an attachment, or "here is the ...". Not "here is what I heard". */
const DELIVERED =
  /(https?:\/\/|\battach(ed|ing|ment)\b|\benclosed\b|\bas promised\b|\bhere(?:'s|’s| is| are) (the|your|a|an|our|that|those|my)\b|\b(link|deck|doc|document|proposal|quote|pricing|recording|summary)( is| are)? (below|attached|here)\b)/i
/** A promise to send something: it only counts with a day in the same sentence. */
const WILL_SEND =
  /\b(i|we)(['’]ll| will|['’]m going to| am going to| are going to)\b[^.!?\n]*\b(send|share|get|have|deliver|forward|put together|email|draft|confirm)\b/i
const RECAP_VERBS =
  /\byou (said|mentioned|told (me|us)|explained|shared|described|asked|raised|flagged|want(ed)?|need(ed)?|are (looking|trying|hoping)|were (looking|trying|hoping))\b|\byou['’]re (looking|trying|hoping)\b|\bwhat i (heard|took away|understood)\b|\bto recap\b|\bas i understand it\b/i
const BULLET = /^\s*[-•*]\s+\S/gm
const FILLER =
  /\b(just following up|just checking in|checking in|touching base|circling back|hope (this|you['’]re|you are|all)[^.\n]{0,24}well|per my last email|bumping this|any update|just wanted to|wanted to follow up|reaching out to see|let me know if you have any questions|looking forward to hearing from you)\b/i
const OUTCOME =
  /\b(agreed|decided|confirmed|approved|signed off|go-ahead|short version|in short|bottom line|tl;?dr|the plan is)\b/i
/** A greeting line ("Hi Priya,") that a summary skips past before the first real sentence. */
const GREETING = /^(hi|hello|hey|dear|good (morning|afternoon|evening))\b[^\n]*\n+/i
/** How much of the body counts as "the first lines": about two sentences. */
const OPENING_WORDS = 40
const VAGUE_SUBJECTS = /^(re:\s*)?(follow(ing)?[ -]?up|checking in|quick question|touching base|hi|hello|meeting|call|update|thanks?( you)?)\s*[!.?]*$/i
/** A subject that opens on a pleasantry and is too short to have said anything after it. */
const VAGUE_START =
  /^(re:\s*)?(follow(ing)?[ -]?up|checking in|touching base|quick (question|follow)|great (chat|meet|talk|connect|speak)\w*|nice (to meet|chat|talk|meet)\w*|good (to|chat|meet|talk)\w*|thanks?( you)?|our (call|meeting|chat|conversation)|today['’]?s? (call|meeting))\b/i

/** Count words the way a reader would: runs of letters, digits and apostrophes. */
export function countWords(text: string): number {
  return (text.match(/[A-Za-z0-9'’$%]+/g) ?? []).length
}

/**
 * The first lines of the body, greeting removed: what an inbox AI summary
 * leans on.
 */
export function openingLines(body: string): string {
  const rest = body.trim().replace(GREETING, '')
  return (rest.match(/\S+/g) ?? []).slice(0, OPENING_WORDS).join(' ')
}

/**
 * What the buyer's inbox shows beside the subject before they open the email:
 * the first hundred or so characters, greeting included, on one line.
 * @param body the email body
 */
export function inboxPreview(body: string): string {
  const flat = body.replace(/\s+/g, ' ').trim()
  return flat.length <= 110 ? flat : `${flat.slice(0, flat.lastIndexOf(' ', 110))}…`
}

/** The body as sentences and lines, links removed so a "?" or a "." inside a URL splits nothing. */
function sentencesOf(text: string): string[] {
  return text
    .replace(URL_RE, ' ')
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.replace(/^\s*[-•*]\s+/, '').trim())
    .filter(Boolean)
}

/** A mention of the call that already happened ("our call", "the meeting today"), which proposes nothing. */
const PAST_CALL =
  /\b(our|today['’]s|yesterday['’]s|this morning['’]s) (call|meeting|chat|conversation|demo|session|sync|discussion)\b|\bthe (call|meeting|chat|conversation|demo|session) (today|yesterday|earlier|this morning|last week|on \w+day)\b/gi

const hasDay = (s: string) => WEEKDAYS.test(s) || DATE_WORDS.test(s)
/** A sentence that proposes something: not a thank-you, and not just a mention of the call that happened. */
const proposes = (s: string) => !THANKS.test(s) && NEXT_STEP.test(s.replace(PAST_CALL, ' '))

/** Whether a subject line says nothing about the call. */
function vagueSubject(s: string): boolean {
  return VAGUE_SUBJECTS.test(s) || (VAGUE_START.test(s) && countWords(s) <= 6)
}

/**
 * Grade one follow-up email.
 * @param subject the subject line (may be empty)
 * @param body the email body, greeting and sign-off included
 */
export function gradeFollowUp(subject: string, body: string): GradeResult {
  const s = subject.trim()
  const b = body.trim()
  const words = countWords(b)
  const lines = sentencesOf(b.replace(GREETING, ''))
  const questions = (b.replace(URL_RE, ' ').match(/\?/g) ?? []).length
  const filler = b.match(FILLER)?.[0] ?? null

  const recap = RECAP_VERBS.test(b) || (b.match(BULLET) ?? []).length >= 2
  const delivered = DELIVERED.test(b)
  const datedPromise = lines.some((l) => WILL_SEND.test(l) && hasDay(l))
  const stepAnywhere = lines.some(proposes)
  const stepWithDay = lines.some((l) => proposes(l) && hasDay(l))

  const opening = sentencesOf(openingLines(b)).filter((l) => !THANKS.test(l))
  const openOutcome = opening.some((l) => OUTCOME.test(l) || RECAP_VERBS.test(l))
  const openStep = opening.some(proposes)

  const checks: GradeCheck[] = [
    {
      id: 'length',
      label: 'Short enough to read on a phone',
      weight: 10,
      pass: words > 0 && words <= 150,
      detail: words === 0 ? 'No body yet.' : `${words} words.`,
      fix: 'Cut to 150 words or fewer. Keep the recap, the promise, the next step and one question; drop the rest.',
    },
    {
      id: 'recap',
      label: 'Recaps what they told you',
      weight: 15,
      pass: recap,
      detail: recap ? 'Found a recap of what they said.' : 'No recap of their words found.',
      fix: 'Add two short lines in their words: the problem they described and why it matters now. Start with "You said" or "What I heard", or use two bullets.',
    },
    {
      id: 'promise',
      label: 'Delivers what you promised',
      weight: 20,
      pass: delivered || datedPromise,
      detail: delivered
        ? 'Found a link, an attachment or "as promised".'
        : datedPromise
          ? 'Found a promise to send something, with a day.'
          : 'Nothing delivered, linked or promised by a day.',
      fix: 'Attach or link the thing you said you would send. If it is not ready, say what you will send and the day: "I will send the security pack by Friday."',
    },
    {
      id: 'next-step',
      label: 'One next step with a date',
      weight: 20,
      pass: stepWithDay,
      detail: !stepAnywhere
        ? 'No next step proposed.'
        : stepWithDay
          ? 'A next step and its day, in the same sentence.'
          : 'A next step, but no day or date beside it.',
      fix: 'Propose one specific next step and put the day in the same sentence: "a 30-minute walkthrough on Tuesday or Thursday?"',
    },
    {
      id: 'summary',
      label: 'Outcome and next step up top',
      weight: 10,
      pass: words > 0 && openOutcome && openStep,
      detail:
        words === 0
          ? 'No body yet.'
          : openOutcome && openStep
            ? 'The first lines carry the outcome and the next step.'
            : openOutcome
              ? 'The first lines carry the outcome, but the next step comes later.'
              : openStep
                ? 'The first lines carry a next step, but not the outcome.'
                : 'The first lines are pleasantries; the outcome and next step come later.',
      fix: 'Inbox AI summaries and preview lines work from the words you typed, and they lead with your opening. Make the first sentence the outcome and the ask: "You want this fixed before January, so I\'d suggest a walkthrough on Tuesday or Thursday."',
    },
    {
      id: 'question',
      label: 'One easy question',
      weight: 10,
      pass: questions >= 1 && questions <= 2,
      detail: `${questions} question mark${questions === 1 ? '' : 's'}.`,
      fix:
        questions === 0
          ? 'End with one question that is easy to answer, such as who else needs to sign off.'
          : 'Keep it to one or two questions; more and they answer none.',
    },
    {
      id: 'subject',
      label: 'Specific subject line',
      weight: 10,
      pass: s.length > 0 && s.length <= 60 && !vagueSubject(s),
      detail:
        s.length === 0
          ? 'No subject line.'
          : vagueSubject(s)
            ? `"${s}" says nothing about the call.`
            : s.length > 60
              ? `${s.length} characters: it will be cut off on a phone.`
              : `${s.length} characters.`,
      fix: 'Name their company and the outcome: "[Company]: what I heard + a proposed next step", under 60 characters.',
    },
    {
      id: 'filler',
      label: 'No filler phrases',
      weight: 5,
      // An empty body has no filler, but it has not earned the points either.
      pass: words > 0 && filler === null,
      detail: words === 0 ? 'No body yet.' : filler ? `Found "${filler}".` : 'None found.',
      fix: 'Cut it. Replace "just checking in", "hope this finds you well" and "let me know if you have any questions" with the first useful sentence or the one question you want answered.',
    },
  ]

  const score = checks.reduce((sum, c) => sum + (c.pass ? c.weight : 0), 0)
  return { score, checks, words }
}

/**
 * One line on what a score means for sending.
 * @param score the score out of 100
 */
export function verdictFor(score: number): string {
  if (score >= 90) return 'Ready to send.'
  if (score >= 70) return 'Close. Fix what is marked below, then send.'
  if (score >= 40) return 'Not yet. The buyer cannot tell what happens next.'
  return 'Start again from the template. This one reads as a nudge, not a follow-up.'
}

/**
 * The checks that failed, the ones worth the most points first.
 * @param result the graded email
 */
export function failedFirst(result: GradeResult): GradeCheck[] {
  return result.checks.filter((c) => !c.pass).sort((a, b) => b.weight - a.weight)
}

/**
 * The fixes as plain text, to paste beside the draft or send to the person who wrote it.
 * @param result the graded email
 * @returns the score line followed by the failed checks, costliest first
 */
export function fixList(result: GradeResult): string {
  const failed = failedFirst(result)
  const lines = [`Follow-up email: ${result.score} out of 100. ${verdictFor(result.score)}`, '']
  if (failed.length === 0) lines.push('Nothing to fix. Send it the same day as the call.')
  failed.forEach((c, n) => lines.push(`${n + 1}. ${c.label} (${c.weight} points). ${c.detail} ${c.fix}`))
  if (failed.length > 0) lines.push('', 'Then send it the same day as the call.')
  return lines.join('\n')
}

/**
 * A worked example that passes every check. The company and the people are
 * invented.
 */
export const SAMPLE_FOLLOW_UP = {
  subject: 'Halden Freight: what I heard + a proposed next step',
  body: `Hi Priya,

Thanks for today. You want renewal reminders fixed before the January batch, so I'd suggest a 30-minute walkthrough with you and Sam on Tuesday or Thursday.

Here is what I took away, so you can correct me if I got it wrong:

- Renewal reminders go out by hand and two were missed last quarter.
- The January renewal batch is the deadline.

As promised, here is the example workflow: https://example.com/workflow

Does Tuesday or Thursday work for you both?

Alex`,
}

/** The same structure with the blanks left open, to fill in. */
export const FOLLOW_UP_TEMPLATE = {
  subject: '[Their company]: what I heard + [next step] on [day]',
  body: `Hi [Name],

You want [the outcome they named] before [their deadline], so I'd suggest [one next step] on [day] or [day].

What I heard, so you can correct me:

- [The problem, in their words]
- [Why it matters now]

As promised, here is [what you said you would send]: [link]

Does [day] work, and who else should join?

[Your name]`,
}

/**
 * Split raw input into subject and body. A first line "Subject: ..." becomes
 * the subject; everything after it is the body.
 * @param raw the email text
 */
export function splitEmail(raw: string): { subject: string; body: string } {
  const text = raw.replace(/^﻿/, '').replace(/\r\n?/g, '\n')
  const m = text.match(/^\s*subject:[ \t]*(.*)\n?/i)
  if (!m) return { subject: '', body: text }
  return { subject: m[1].trim(), body: text.slice(m[0].length) }
}

/**
 * Format a result as readable text: score, verdict, then one line per check.
 * @param result the graded email
 */
export function formatText(result: GradeResult): string {
  const out = [`Score: ${result.score}/100. ${verdictFor(result.score)}`, '']
  for (const c of result.checks) {
    out.push(`${c.pass ? 'PASS' : 'FAIL'}  ${c.label} (${c.weight}): ${c.detail}`)
  }
  const failed = failedFirst(result)
  if (failed.length > 0) {
    out.push('', 'Fixes, costliest first:')
    failed.forEach((c, n) => out.push(`${n + 1}. ${c.label}: ${c.fix}`))
  }
  return out.join('\n')
}
