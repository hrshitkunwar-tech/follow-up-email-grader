# follow-up-email-grader

[![tests](https://github.com/hrshitkunwar-tech/follow-up-email-grader/actions/workflows/test.yml/badge.svg)](https://github.com/hrshitkunwar-tech/follow-up-email-grader/actions/workflows/test.yml) [![secret scan](https://github.com/hrshitkunwar-tech/follow-up-email-grader/actions/workflows/secret-scan.yml/badge.svg)](https://github.com/hrshitkunwar-tech/follow-up-email-grader/actions/workflows/secret-scan.yml) [![release](https://img.shields.io/github/v/release/hrshitkunwar-tech/follow-up-email-grader)](https://github.com/hrshitkunwar-tech/follow-up-email-grader/releases) [![licence: MIT](https://img.shields.io/badge/licence-MIT-blue)](LICENSE) [![node 20+](https://img.shields.io/badge/node-20%2B-blue)](package.json)

Grades a sales follow-up email against eight rule-based checks and returns a score out of 100 with a fix for each failed check.

No model and no network calls. Every point comes from a check you can read in `src/index.ts` and reproduce by hand.

## What it checks

| Check | Points | Passes when |
| --- | --- | --- |
| Short enough to read on a phone | 10 | The body has 1 to 150 words. |
| Recaps what they told you | 15 | The body reports the buyer's words ("you said", "you mentioned", "what I heard", "to recap" and similar), or has two or more bullet lines. |
| Delivers what you promised | 20 | The body has a link, an attachment, "as promised", or "here is the/your/a ...", or a sentence promising to send something ("I will send ...") that names a day. "Here is what I heard" does not count. |
| One next step with a date | 20 | One sentence proposes a meeting or decision (call, demo, walkthrough, review, pilot, sign-off and similar) and names a day or date in that same sentence. Thank-you lines and mentions of the call that already happened ("our call", "the meeting yesterday") do not count. |
| Outcome and next step up top | 10 | The first 40 words after the greeting, thank-you lines skipped, carry both an outcome or recap ("agreed", "decided", "you said" and similar) and a proposed next step. |
| One easy question | 10 | The body has one or two question marks. Question marks inside links are ignored. |
| Specific subject line | 10 | The subject is 1 to 60 characters and is not vague ("Following up", "Checking in", "Great chatting", "Our call" and similar short pleasantries). |
| No filler phrases | 5 | The body is not empty and has none of: "just following up", "just checking in", "checking in", "touching base", "circling back", "hope you are well" and variants, "per my last email", "bumping this", "any update", "just wanted to", "wanted to follow up", "reaching out to see", "let me know if you have any questions", "looking forward to hearing from you". |

Verdicts: 90 and above "Ready to send", 70 to 89 "Close", 40 to 69 "Not yet", below 40 "Start again from the template".

## Quickstart

Requires Node 20 or later. It installs straight from this repository and builds on first run.

```sh
npx github:hrshitkunwar-tech/follow-up-email-grader email.txt
```

The email file is plain text. A first line starting `Subject:` is read as the subject line; the rest is the body. You can also pass the subject as a flag and pipe the body in:

```sh
cat body.txt | npx github:hrshitkunwar-tech/follow-up-email-grader --subject "Acme: pricing sheet + Thursday call"
npx github:hrshitkunwar-tech/follow-up-email-grader email.txt --json
```

Options: `--subject <text>`, `--json`, `-h`/`--help`. Use `-` as the file name to read stdin.

### As a library

```sh
npm install github:hrshitkunwar-tech/follow-up-email-grader
```

```ts
import { gradeFollowUp, failedFirst, fixList } from 'follow-up-email-grader'

const result = gradeFollowUp('Acme: pricing sheet + Thursday call', body)
result.score            // 0 to 100
result.checks           // one entry per check: id, label, weight, pass, detail, fix
failedFirst(result)     // failed checks, highest weight first
fixList(result)         // the fixes as plain text
```

Other exports: `verdictFor`, `countWords`, `openingLines`, `inboxPreview`, `splitEmail`, `formatText`, `SAMPLE_FOLLOW_UP` (a worked example that scores 100) and `FOLLOW_UP_TEMPLATE` (the same structure with blanks).

## Example

Input (`email.txt`, invented):

```text
Subject: Following up

Hi Jordan,

Hope you are doing well. It was great to meet you and the team yesterday. Happy to set up a demo with our solutions team whenever suits.

I will send the case study soon.

Best,
Casey
```

`npx github:hrshitkunwar-tech/follow-up-email-grader email.txt` prints:

```text
Score: 10/100. Start again from the template. This one reads as a nudge, not a follow-up.

PASS  Short enough to read on a phone (10): 38 words.
FAIL  Recaps what they told you (15): No recap of their words found.
FAIL  Delivers what you promised (20): Nothing delivered, linked or promised by a day.
FAIL  One next step with a date (20): A next step, but no day or date beside it.
FAIL  Outcome and next step up top (10): The first lines carry a next step, but not the outcome.
FAIL  One easy question (10): 0 question marks.
FAIL  Specific subject line (10): "Following up" says nothing about the call.
FAIL  No filler phrases (5): Found "Hope you are doing well".

Fixes, costliest first:
1. Delivers what you promised: Attach or link the thing you said you would send. If it is not ready, say what you will send and the day: "I will send the security pack by Friday."
2. One next step with a date: Propose one specific next step and put the day in the same sentence: "a 30-minute walkthrough on Tuesday or Thursday?"
3. Recaps what they told you: Add two short lines in their words: the problem they described and why it matters now. Start with "You said" or "What I heard", or use two bullets.
4. Outcome and next step up top: Inbox AI summaries and preview lines work from the words you typed, and they lead with your opening. Make the first sentence the outcome and the ask: "You want this fixed before January, so I'd suggest a walkthrough on Tuesday or Thursday."
5. One easy question: End with one question that is easy to answer, such as who else needs to sign off.
6. Specific subject line: Name their company and the outcome: "[Company]: what I heard + a proposed next step", under 60 characters.
7. No filler phrases: Cut it. Replace "just checking in", "hope this finds you well" and "let me know if you have any questions" with the first useful sentence or the one question you want answered.
```

## Limits

- Rule-based pattern matching, not a language model. It checks structure and wording, not whether the content is true, relevant or well judged.
- English only. Every pattern (weekdays, month names, "you said", filler phrases) is an English word list.
- It cannot tell whether the recap matches what the buyer actually said, whether the attachment is the one you promised, or whether the proposed day suits anyone.
- A phrasing outside its word lists can fail a check it deserves to pass, and an email written to the rules can pass without being good.
- Dates are matched as words and simple formats ("Tuesday", "next week", "12 Jan", "3pm", "12/01"). It does not check that the date is in the future.
- Placeholders such as "[day]" are not read as dates.

## Development

```sh
npm ci
npm run build
npm test
```

Try it in the browser: https://mindlyft.io/tools/follow-up-email-grader

## Licence

MIT. See [LICENSE](LICENSE). The Mindlyft name and logo are not covered by the licence.

---

Built by Mindlyft: https://mindlyft.io/r/gh
