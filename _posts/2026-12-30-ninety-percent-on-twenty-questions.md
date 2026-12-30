---
title: "Your agent scored 90%. On how many questions?"
description: "Eighteen right answers out of twenty sounds like 90%. The true figure could easily be 70%. Here is a short calculation that tells you how much an evaluation proves, and how to compare two versions fairly."
topic: Evaluation
image:
  path: /assets/images/ninety-percent-on-twenty-questions-social.png
  width: 1200
  height: 630
  alt: "Your agent scored 90%. On how many questions?"
book: databricks-ai-agents
---

You test your agent on 20 questions and it gets 18 right. The slide says "90% accurate". Somebody asks if it is ready for customers.

A more careful slide would say "somewhere between 70% and 97%". That isn't pessimism. It is what 20 questions can tell you.

## Why so wide?

Your 20 questions are a small sample of everything customers will ask. With another 20, the agent might have got 16 right, or 20. The score moves because of the questions you happened to choose.

A confidence interval puts a number on that. This version, called the [Wilson interval](https://www.itl.nist.gov/div898/handbook/prc/section2/prc241.htm), works well for small tests:

```python
from math import sqrt

def score_range(correct, total, z=1.96):
    p = correct / total
    centre = p + z * z / (2 * total)
    margin = z * sqrt(p * (1 - p) / total + z * z / (4 * total * total))
    scale = 1 + z * z / total
    return round(100 * (centre - margin) / scale), round(100 * (centre + margin) / scale)

for correct, total in [(18, 20), (90, 100), (450, 500)]:
    print(correct, total, score_range(correct, total))
```

| Result | Score | Likely range |
| --- | --- | --- |
| 18 of 20 | 90% | 70% to 97% |
| 90 of 100 | 90% | 83% to 94% |
| 450 of 500 | 90% | 87% to 92% |

The same 90% means three different things.

## Comparing two versions

Now you change the prompt. The old version got 17 of 20, the new one 18. Better?

Don't compare the totals. Put the two versions side by side on the same questions, and look only at those where they disagree:

| | New version right | New version wrong |
| --- | --- | --- |
| **Old version right** | 15 | 2 |
| **Old version wrong** | 3 | 0 |

The new version fixed three questions and broke two. That is close to tossing a coin five times, so you have learned nothing yet about which is better.

You have learned something more useful, though. Go and read the two that broke. They were fine yesterday, and your change did that.

## More questions, or better ones?

Going from 20 to 100 questions narrows the range a lot. Going from 100 to 500 costs five times as much and helps less. After about a hundred, it matters more **which** questions you have:

- **Take them from real use.** Questions that the team invents are too polite and too clear.
- **Split them by type.** An agent can score 90% overall and 40% on refunds. The average hides it, and the refunds are what people complain about.
- **Add every failure.** When a customer finds a mistake, put that question in the test. It can then never come back unnoticed.

Keep some questions that you don't look at while you improve the prompt. If you tune on all of them, you are teaching the agent the test.

## Not all mistakes count the same

An agent that says "I don't know, let me pass you to a colleague" has failed politely. An agent that promises a refund that isn't allowed has cost you money.

If both count as one wrong answer, the score can go up while the agent gets more dangerous. So count the serious ones separately, and give them their own limit. For some of them, the limit is zero.

Be careful with that word too. No serious mistakes in 100 questions doesn't mean they never happen. A useful rule: if you see none in *n* tries, the true rate could still be as high as about 3 ÷ *n*. With 100 questions, that is 3%.

## What to put on the slide

> 90 of 100 real customer questions answered correctly (likely range 83% to 94%). Refund questions: 14 of 20. No unauthorised promises seen.

It is longer than "90% accurate". It also tells the person exactly what to ask next, which is what about refunds.
