---
title: "Genie passed your benchmark. What did it pass?"
description: "An AI judge now marks Genie's benchmark answers as good or bad. It reads what you wrote next to the question, so a vague note gives a vague pass. Here is how to write one that means something."
topic: Evaluation
image:
  path: /assets/images/genie-benchmark-what-good-means-social.png
  width: 1200
  height: 630
  alt: "Genie passed your benchmark. What did it pass?"
book: databricks-genie-ontology
---

Your Genie Agent scores 18 out of 20 on its benchmark. You are about to open it to 200 people. What has the score really tested?

That depends less on Genie than on what you wrote next to each question.

## How the marking works

A benchmark in Genie is a list of questions. [A language model acts as the judge](https://docs.databricks.com/aws/en/genie/benchmarks) and marks each answer **Good** or **Bad**. It looks at everything Genie did, including the SQL, the results and the final text.

The judge compares the answer with two things that you can provide: the correct SQL, and a note about what a good answer must contain. If you give it neither, it has only the question. It can then tell whether the answer sounds reasonable. It can't tell whether it is right, because it doesn't know your business any better than Genie does.

So a question by itself is a weak test. Two models agree with each other, and you have a pass.

## What the judge lets through

By default, it accepts differences that don't change the meaning: other column names, another order of the rows, or a small rounding difference. That is sensible. You don't want to fail an answer because a column is called `total` and not `revenue`.

Sometimes, though, one of those details is the point:

- "List our top five customers." The order matters.
- "What do we owe this supplier?" For an invoice, a small rounding difference is an error.

The judge can't guess this. Write it down.

## A note that does its job

Here is a question with a weak note:

> **Question:** What was revenue in the third quarter?
> **Note:** Should give the correct revenue.

And with a strong one:

> **Note:** Must use the financial year, so Q3 is October to December. Must leave out cancelled orders. Must state the currency. Extra columns are fine. The amount must match exactly.

The second version tells the judge what to check. It also tells the next person in your team what "revenue" means here. If you can't write such a note, that is useful to know: the question isn't ready, and Genie isn't the problem.

## Choose questions that can fail

If you take your questions from a demo, everything passes. A useful set has a bit of everything:

| Type | Example | What it tests |
| --- | --- | --- |
| Everyday | "Sales by region last month" | The basics still work |
| Same meaning, other words | "How did each area do in November?" | It understands, and doesn't just match words |
| A word with a special meaning | "Active customers" | Your definition is used |
| A wrong assumption | "Why did sales fall in May?", when they rose | It corrects the person |
| Not in the data | "What will our competitor charge?" | It says that it doesn't know |

The last two are missing from most benchmarks, and they are where trust is lost. An agent that politely invents an answer is worse than one that has none.

## Check the judge, too

The judge is a language model, so it can be wrong. For the first run, read all 20 answers yourself, and mark them before you look at its rating.

If you disagree on more than one or two, improve the notes. You can also change a rating by hand. After that, you only need to read the failures and a few of the passes.

## What the score can't tell you

With 20 questions, 18 passes could mean that the agent is right about 97% of the time, or only about 70%. The sample is small. Don't celebrate when 18 turns into 19.

Compare **question by question** instead. After each change, look for anything that was good and is now bad. One such question tells you more than the total.

And keep adding. Each time a user reports a wrong answer, put that question in the benchmark with a clear note. In three months, you will have a test that nobody could have invented at a desk.
