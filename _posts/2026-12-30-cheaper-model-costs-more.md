---
title: "The cheaper model that costs six times more"
description: "A price list compares calls. Your business pays for finished tasks, including the ones that a person has to finish. Here is the short calculation that often turns the choice around."
topic: Cost
image:
  path: /assets/images/cheaper-model-costs-more-social.png
  width: 1200
  height: 630
  alt: "The cheaper model that costs six times more"
book: databricks-production-agents
---

You have two models for your claims agent. A run with the small one costs 2 cents. A run with the large one costs 5 cents. With 10,000 tasks a month, that is $200 or $500, so the choice seems easy.

It is missing a column: how often does each one finish the job?

## Add the people

Suppose that you test both on real tasks. The small model completes 60% of them correctly, and the large one 95%. When a task isn't completed, a colleague does it by hand. That takes a few minutes and costs about $4.

```python
def cost_per_task(run_cost, success_rate, person_cost):
    return run_cost + (1 - success_rate) * person_cost

print(round(cost_per_task(0.02, 0.60, 4.00), 2))
print(round(cost_per_task(0.05, 0.95, 4.00), 2))
```

| | Small model | Large model |
| --- | --- | --- |
| One run | $0.02 | $0.05 |
| Completed correctly | 60% | 95% |
| People, per task | $1.60 | $0.20 |
| **Total per task** | **$1.62** | **$0.25** |
| 10,000 tasks | $16,200 | $2,500 |

The model that costs less than half as much per run costs more than six times as much per task.

These are example figures, and yours will be different. Look at the structure, though. In both columns, the model is the smallest number.

## When the small model wins

The same formula shows when to choose the cheap one. The extra 3 cents for each run must be paid for by fewer handovers:

> extra run cost ÷ cost of a person = improvement you need

0.03 ÷ 4.00 is 0.75%. So the large model only has to finish about one more task in 133 to pay for itself.

Now take a task where failure costs almost nothing, such as suggesting a title for a note. If a person ignores a bad suggestion, that costs perhaps one cent. Then the large model would need to be 300% better, which is impossible. Use the small one and don't think about it again.

So don't choose one model for the company. Choose one for each type of task.

## The failures you don't see

The table counts tasks that the agent knew it couldn't finish. There is a third group: tasks that it finished **wrongly**, and that nobody noticed.

A person fixes a failed claim for $4. A claim that is paid incorrectly might cost $400. If the small model does this in 1% of cases, that adds another $4 to the average task, and it is suddenly the biggest number in the table.

It is also the hardest to measure, because by definition nobody reported it. Take a small random sample of "completed" tasks each week, and have someone check them.

## Before you change the model

A bigger model isn't the only way to raise the 60%. Read 20 of the failures first. You will often find that:

- the information wasn't in the documents, so no model could have answered
- a tool returned an error, and the agent gave up
- five of the twenty are the same problem

Fixing one tool can improve the success rate more than any model can, and it costs nothing per run.

You can also use both. Let the small model go first and send the difficult cases to the large one. This works if you have a reliable sign that a case is difficult, such as a failed check or a missing document. The model's own opinion that it did well isn't a reliable sign.

## The number for your dashboard

Report **cost per correctly completed task**, with these parts next to it: model, tools, people and corrections. Everyone understands it, and it can't be improved by making the agent worse.

"Cost per token" can.
