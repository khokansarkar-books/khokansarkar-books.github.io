---
title: "Your AI agent is 91% accurate. Your users see 71%"
description: "One average hides the kind of question your agent always gets wrong. If people ask that kind most, the real score is much lower. Here is how to see it with two small tables and one query."
topic: Agent evaluation
image:
  path: /assets/images/agent-accuracy-average-social.png
  width: 1200
  height: 630
  alt: "Your AI agent is 91% accurate. Your users see 71%"
book: snowflake-cortex-ai-agents
---

You test your agent with 100 questions and it gets 91 right. The team is happy, and it goes live. Within a week, people say it is wrong all the time.

Both can be true.

## Look inside the 91

Here are the same 100 questions, split by type:

| Type of question | Asked | Right | Accuracy |
| --- | --- | --- | --- |
| Simple total | 40 | 40 | 100% |
| Top 10 list | 30 | 29 | 97% |
| Comparison | 20 | 19 | 95% |
| Date range | 10 | 3 | 30% |

The agent does not make random mistakes. It is very good at three things and bad at one. Ask about "last quarter" or "the week before Diwali", and it is usually wrong.

The average hides this, because the test has only ten questions of that type.

## Why users see 71%

People who write tests like simple totals, because they are easy to write and easy to check. Real users ask about dates all the time. Suppose the real mix looks like this:

| Type | Share of real questions | Accuracy | Adds |
| --- | --- | --- | --- |
| Simple total | 25% | 100% | 25.0 |
| Top 10 list | 15% | 97% | 14.5 |
| Comparison | 20% | 95% | 19.0 |
| Date range | 40% | 30% | 12.0 |

The total is 70.5, so about **71%**. The agent is the same and the answers are the same. Only the mix of questions changed.

![The same agent scores 91% on the test mix and 71% on the real mix](/assets/images/agent-accuracy-average-diagram.png)

## Give each type its own pass mark

You need two small tables. `eval_results` has one row for each test question, with `question_type` and `is_correct`. `eval_targets` has one row for each type, with the accuracy you need (`min_accuracy_pct`).

```sql
SELECT
  t.question_type,
  COUNT(r.question_id) AS asked,
  ROUND(100 * AVG(IFF(r.is_correct, 1, 0))) AS accuracy_pct,
  t.min_accuracy_pct,
  COUNT(r.question_id) >= 10
    AND 100 * AVG(IFF(r.is_correct, 1, 0)) >= t.min_accuracy_pct
    AS passes
FROM eval_targets t
LEFT JOIN eval_results r
  ON r.question_type = t.question_type
  AND r.run_id = 'run-42'
GROUP BY t.question_type, t.min_accuracy_pct
ORDER BY accuracy_pct;
```

The rule for a release is now simple: **every type must pass**. An excellent score in one type cannot pay for a bad score in another.

The query starts from the targets on purpose. If nobody wrote any date questions, the type still appears, with 0 asked and `passes` false. A type you forgot to test should stop the release, not slip through it.

## Choose the pass marks before the test

If you see the score first, you will find a reason to accept it. Decide earlier, and ask what a wrong answer costs:

- A wrong product suggestion is a small problem. 85% may be fine.
- A wrong sales figure can end up in a board report. Ask for 95% or more.
- A wrong answer about pay or safety should not depend on a percentage. Send those questions to a person.

## Be honest about small numbers

Ten questions are not many. One more right answer moves the score by ten points, so 80% and 90% may be only luck. Ten is enough to see that 30% is bad. It is not enough to prove that 95% is good.

Put your effort where it counts. Write 40 more date questions before you write another simple total.

Agents can also give different answers to the same question. Run each question three times, and count it as right only if all three are right.

## Then fix the right thing

Once you know the type, the cause is often easy to find. For date ranges, look for these:

- The agent does not know when your financial year starts.
- "Last week" means Monday to Sunday for you, and the last seven days for the agent.
- The table has two date columns, and the agent picks the wrong one.

You can solve all three by describing your dates better in the semantic view. You do not need a bigger model.

## Check your own agent

1. Take 50 real questions from your users and give each one a type. That is your real mix.
2. Compare it with the mix in your test. The biggest gap is where to write new questions.
3. Report the lowest type next to the average, every time.
