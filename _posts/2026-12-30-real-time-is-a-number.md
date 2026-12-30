---
title: "They asked for real time. Ask for a number instead"
description: "\"Real time\" can mean one second or one hour, and the difference decides your design and your bill. Here is how to turn the words into a number, with the arithmetic behind it."
topic: Architecture
image:
  path: /assets/images/real-time-is-a-number-social.png
  width: 1200
  height: 630
  alt: "They asked for real time. Ask for a number instead"
book: databricks-data-architect-interview
---

"The business wants a real-time sales dashboard. Design it."

A candidate who starts drawing a streaming platform has missed the first step. The interviewer has given you a word that means nothing yet, to see if you notice.

## Turn the word into a number

Ask what people do with the screen, and how often they look:

| Who uses it | What they do | Data can be this old |
| --- | --- | --- |
| Fraud check | Blocks a payment before it completes | Under a second |
| Warehouse floor | Sends pickers to the next order | A minute or two |
| Store manager | Moves staff between tills | 15 to 30 minutes |
| Finance | Closes the day | Next morning |

All four may say "real time". Only the first one needs it in the strict sense. The numbers here are examples. The real ones come from the people who use the data, and it helps to get them in writing.

## How old is the data, really?

Teams often say "it runs every hour, so the data is at most an hour old". It is older than that.

A sale that happens just after a run starts must wait for the next run, and then for that run to finish:

**worst age = time between runs + length of a run**

![A sale made just after the 9:00 run starts is picked up at 10:00 and visible at 10:10, so it is 70 minutes old](/assets/images/real-time-is-a-number-diagram.png)

Here is that sum with invented but reasonable run times, including start-up:

| Schedule | One run | Worst age | Compute running per day |
| --- | --- | --- | --- |
| Every hour | 10 min | 70 min | 4 hours |
| Every 15 min | 5 min | 20 min | 8 hours |
| Every 5 min | 3 min | 8 min | 14.4 hours |
| Always on | none | seconds | 24 hours |

Going from 70 minutes to 20 doubles the compute time in this example. Going from 8 minutes to seconds adds almost 10 more hours each day. That is the conversation to have with the business, and now it has numbers in it.

## Look at the whole path

Your pipeline is only one part. If the tills send their sales every 30 minutes, a one-second pipeline gives you data that is 30 minutes old, at a much higher price.

Add up every wait: the source, each job in the chain, and how often the dashboard refreshes. Then improve the longest one. It is often not the one people are asking you to rebuild.

## Then choose the technology

On Databricks, [the trigger setting](https://docs.databricks.com/aws/en/structured-streaming/triggers) covers most of this range without a new design:

- **Minutes to hours:** `availableNow=True` in a scheduled job. It processes what is new, then stops.
- **Seconds to a minute:** `processingTime='10 seconds'`, on compute that stays on.
- **Under a second:** real-time mode, for operational decisions such as the fraud check.

The first two can share the same query and checkpoint. So start with the slower one, and change the trigger when somebody shows that they need it. Set a trigger on purpose, too. The default keeps asking the source for new data, and that can add storage charges.

## What to say in the interview

> "Before I design it, I'd ask what decision the dashboard supports and how old the data may be. Say the answer is 20 minutes. Then a 15-minute schedule with a 5-minute run meets it, and it costs far less than an always-on stream. I'd check how often the tills send data, because I can't be fresher than the source. If a real sub-second need appears, I'd build that path separately and keep it small."

## Follow-ups to expect

- **What if a run takes longer than the gap between runs?** Then you fall behind. Alert on run length, not only on failure.
- **How do users know how old the data is?** Show it. "Sales up to 14:20" on the dashboard prevents many arguments.
- **What if they insist on seconds?** Price both options and let them choose. Some will pay for it, and that is a fair decision.

## Check your own pipelines

Take one that runs every few minutes. Find out how often anybody opens the result. If it is once in the morning, you know where to save money first.

*Already read the book? A short, [honest review on Amazon](https://www.amazon.com/review/create-review?asin=B0HTC3R7JG) helps other readers find it.*
