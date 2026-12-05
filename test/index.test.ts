import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  gradeFollowUp,
  countWords,
  openingLines,
  inboxPreview,
  fixList,
  failedFirst,
  verdictFor,
  SAMPLE_FOLLOW_UP,
  FOLLOW_UP_TEMPLATE,
  splitEmail,
  formatText,
} from '../src/index.js'

/**
 * The grader tells people their email is weak, so its rules get tests. The
 * worked example must pass every check: it is the reference for the rules.
 * Every company, person and email in this file is invented.
 */

test('the worked example scores 100 and passes every check', () => {
  const r = gradeFollowUp(SAMPLE_FOLLOW_UP.subject, SAMPLE_FOLLOW_UP.body)
  const failed = r.checks.filter((c) => !c.pass).map((c) => `${c.id}: ${c.detail}`)
  assert.deepEqual(failed, [])
  assert.equal(r.score, 100)
})

test('a "just checking in" email fails the checks it should', () => {
  const r = gradeFollowUp('Following up', 'Hi, just checking in after our call. Let me know your thoughts.')
  const failed = new Set(r.checks.filter((c) => !c.pass).map((c) => c.id))
  for (const id of ['recap', 'promise', 'next-step', 'summary', 'question', 'subject', 'filler']) {
    assert.ok(failed.has(id), `expected ${id} to fail`)
  }
  assert.ok(r.score <= 20, `score ${r.score} should be low`)
})

test('a next step without a day does not pass', () => {
  const r = gradeFollowUp('Acme: next step', 'Happy to set up a walkthrough with your team. Who should join?')
  assert.equal(r.checks.find((c) => c.id === 'next-step')?.pass, false)
})

test('too many questions fail; one or two pass', () => {
  assert.equal(gradeFollowUp('x', 'A? B? C?').checks.find((c) => c.id === 'question')?.pass, false)
  assert.equal(gradeFollowUp('x', 'A? B?').checks.find((c) => c.id === 'question')?.pass, true)
})

test('an empty email scores 0 and long ones fail length', () => {
  assert.equal(gradeFollowUp('', '').score, 0)
  const long = Array.from({ length: 160 }, () => 'word').join(' ')
  assert.equal(gradeFollowUp('x', long).checks.find((c) => c.id === 'length')?.pass, false)
  assert.equal(countWords("don't stop, it's $5"), 4)
})

test('"after our call" is not read as a proposed next step', () => {
  const c = gradeFollowUp('x', 'Hi, just checking in after our call.').checks.find((k) => k.id === 'next-step')
  assert.equal(c?.detail, 'No next step proposed.')
  const d = gradeFollowUp('x', 'Can we do a quick call on Tuesday?').checks.find((k) => k.id === 'next-step')
  assert.equal(d?.pass, true)
})

test('weights still add up to 100', () => {
  assert.equal(gradeFollowUp('', '').checks.reduce((n, c) => n + c.weight, 0), 100)
})

test('the opening skips the greeting and stops after about two sentences', () => {
  assert.equal(openingLines('Hi Priya,\n\nThanks for today.'), 'Thanks for today.')
  assert.equal(openingLines(Array.from({ length: 60 }, () => 'w').join(' ')).split(' ').length, 40)
})

test('an outcome and next step buried under pleasantries fail the summary check', () => {
  const buried = `Hi Priya,

Thanks so much for the time today, it was great to meet the whole team and hear how the quarter is going. Really appreciated the candour about where things stand, and the tour of the new dashboard was a treat.

You want renewal reminders fixed before January, so I'd suggest a walkthrough on Tuesday.`
  const c = gradeFollowUp('x', buried).checks.find((k) => k.id === 'summary')
  assert.equal(c?.pass, false)
  assert.match(c?.detail ?? '', /pleasantries/)
})

test('an opening with the outcome and the ask passes the summary check', () => {
  const up = 'Hi Priya,\n\nAgreed on the pilot, so I\'d suggest a 30-minute call on Tuesday to scope it.'
  assert.equal(gradeFollowUp('x', up).checks.find((k) => k.id === 'summary')?.pass, true)
  const stepOnly = 'Hi,\n\nCan we book a demo on Friday?'
  assert.match(gradeFollowUp('x', stepOnly).checks.find((k) => k.id === 'summary')?.detail ?? '', /not the outcome/)
})

/**
 * The emails below were graded by hand. The first version of the
 * grader gave the "thanks for today" email 90 out of 100, because it looked
 * for words anywhere in the body. Each case here is one of those false passes.
 */
const pass = (subject: string, body: string, id: string) => gradeFollowUp(subject, body).checks.find((c) => c.id === id)?.pass

test('a pleasant email that says nothing scores low (by hand: length 10 + no filler 5)', () => {
  const r = gradeFollowUp(
    'Great chatting',
    'Hi Dana,\n\nThanks for the call today. Happy to chat more whenever works. Here is what I think: your team is great.\n\nBest,\nMo',
  )
  assert.equal(r.score, 15)
})

test('the usual "wanted to follow up" email passes only the length check (by hand: 10)', () => {
  const r = gradeFollowUp(
    'Following up on our call',
    'Hi Dana,\n\nHope you are doing well. It was great to meet you and the team yesterday. I wanted to follow up on our conversation and see if you had any questions. Let me know if you would like to schedule a demo with our solutions team, and I can send over some times. Looking forward to hearing from you.\n\nBest,\nMo',
  )
  assert.deepEqual(r.checks.filter((c) => c.pass).map((c) => c.id), ['length'])
  assert.equal(r.score, 10)
})

test('"thanks for today" is not a date for a next step, and the day must sit in the same sentence', () => {
  assert.equal(pass('x', 'Thanks for the call today. Happy to set up a demo.', 'next-step'), false)
  assert.equal(pass('x', 'Happy to set up a demo. I am out on Friday.', 'next-step'), false)
  assert.equal(pass('x', 'Can we meet Thursday?', 'next-step'), true)
})

test('"here is what I heard" delivers nothing; a link, an attachment or a dated promise does', () => {
  assert.equal(pass('x', 'Here is what I heard. You mentioned exports take two days.', 'promise'), false)
  assert.equal(pass('x', 'I have attached the integration overview.', 'promise'), true)
  assert.equal(pass('x', 'I will send the security pack by Friday.', 'promise'), true)
  assert.equal(pass('x', 'I will send the security pack soon.', 'promise'), false)
})

test('flattery is not a recap', () => {
  assert.equal(pass('x', 'Your team is great.', 'recap'), false)
  assert.equal(pass('x', 'You said legal review takes two weeks.', 'recap'), true)
})

test('a question mark inside a link is not a question', () => {
  const body = 'As promised: https://example.com/sheet?id=4&v=2 and https://example.com/b?x=1 and https://example.com/c?y=2\n\nDoes Thursday work?'
  assert.equal(gradeFollowUp('x', body).checks.find((c) => c.id === 'question')?.detail, '1 question mark.')
})

test('a subject that opens on a pleasantry is vague; a long one with substance is not', () => {
  assert.equal(pass('Following up on our call', 'x', 'subject'), false)
  assert.equal(pass('Great chatting', 'x', 'subject'), false)
  assert.equal(pass('Tidewater: pricing sheet + Thursday walkthrough', 'x', 'subject'), true)
})

test('a good email written a different way still scores 100', () => {
  const r = gradeFollowUp(
    'Tidewater: security doc Friday + next step',
    'Hi Dana,\n\nYou need SOC 2 evidence before legal signs, so I will send the security pack by Friday and suggest a call with your CISO on Tuesday.\n\nYou said legal review takes two weeks.\n\nWho else should be on Tuesday?\n\nMo',
  )
  assert.deepEqual(failedFirst(r), [])
  assert.equal(r.score, 100)
})

test('the fix list puts the biggest failures first and carries only the result', () => {
  const r = gradeFollowUp('Following up', 'Hi, just checking in after our call. Let me know your thoughts.')
  const failed = failedFirst(r)
  assert.ok(failed.length >= 5)
  for (let n = 1; n < failed.length; n++) assert.ok(failed[n - 1].weight >= failed[n].weight)
  const text = fixList(r)
  assert.ok(text.startsWith(`Follow-up email: ${r.score} out of 100.`))
  assert.ok(text.includes('1. '))
  assert.ok(!/[\u2013\u2014]/.test(text), 'no dashes')
  assert.ok(fixList(gradeFollowUp(SAMPLE_FOLLOW_UP.subject, SAMPLE_FOLLOW_UP.body)).includes('Nothing to fix'))
})

test('the verdict moves with the score', () => {
  assert.equal(verdictFor(100), 'Ready to send.')
  assert.notEqual(verdictFor(75), verdictFor(100))
  assert.notEqual(verdictFor(50), verdictFor(75))
  assert.notEqual(verdictFor(10), verdictFor(50))
})

test('the inbox preview is the first hundred or so characters on one line', () => {
  const p = inboxPreview(SAMPLE_FOLLOW_UP.body)
  assert.ok(p.startsWith('Hi Priya, Thanks for today.'))
  assert.ok(p.length <= 111)
  assert.equal(inboxPreview('Short one.'), 'Short one.')
})

test('the blank template keeps the structure and leaves the facts blank', () => {
  assert.ok(FOLLOW_UP_TEMPLATE.body.includes('[Name]'))
  const failed = failedFirst(gradeFollowUp(FOLLOW_UP_TEMPLATE.subject, FOLLOW_UP_TEMPLATE.body)).map((c) => c.id)
  // Only the day is missing, because "[day]" is a blank, not a date.
  assert.deepEqual(failed, ['next-step'])
})

test('the fix list carries no link or sign-off from the hosted tool', () => {
  assert.ok(!/https?:\/\//.test(fixList(gradeFollowUp('Following up', 'Just checking in.'))))
})

test('splitEmail reads a leading Subject: line and leaves the rest as the body', () => {
  assert.deepEqual(splitEmail('Subject: Acme: next step\r\nHi,\r\nBody.'), { subject: 'Acme: next step', body: 'Hi,\nBody.' })
  assert.deepEqual(splitEmail('Hi,\nNo subject here.'), { subject: '', body: 'Hi,\nNo subject here.' })
})

test('formatText lists every check and the fixes, costliest first', () => {
  const t = formatText(gradeFollowUp('Following up', 'Just checking in.'))
  assert.ok(t.startsWith('Score: '))
  assert.equal(t.split('\n').filter((l) => /^(PASS|FAIL) /.test(l)).length, 8)
  assert.match(t, /Fixes, costliest first:\n1\. (Delivers what you promised|One next step with a date):/)
})
