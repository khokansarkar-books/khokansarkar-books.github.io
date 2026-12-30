---
title: "Five services at 99.9% don't give you 99.9%"
description: "Each part of your data platform meets its target, and the platform still misses its own. The reason is multiplication. Here is how to work out a number you can promise."
topic: Architecture
image:
  path: /assets/images/five-services-availability-social.png
  width: 1200
  height: 630
  alt: "Five services at 99.9% don't give you 99.9%"
book: databricks-data-architect
---

A sales director asks for a dashboard that is "always there". You look at the parts: the source system, the ingestion service, storage, the SQL warehouse and the dashboard tool. Each one is available 99.9% of the time. So you promise 99.9%.

You have just promised something your design can't do.

## Multiply, don't average

The dashboard shows fresh numbers only when all five parts work. If they fail independently, you multiply:

0.999 × 0.999 × 0.999 × 0.999 × 0.999 = **0.995**

![Five services in a row, each available 99.9 percent of the time, give 99.5 percent together](/assets/images/five-services-availability-diagram.png)

The difference looks tiny until you turn it into time:

| | Availability | Down each year |
| --- | --- | --- |
| One part | 99.9% | 8.8 hours |
| All five | 99.5% | 43.7 hours |

That is more than a working week, with every supplier keeping their promise.

To give the director 99.9% overall, each of the five parts would need about 99.98%. You probably can't buy that for all of them.

## Three ways to get a better number

**1. Remove parts from the chain.** This is the cheapest improvement and the one people forget. If a file goes from the source to a landing server, then to an integration tool, then to storage, ask what each stop is for. Going from five parts to three, at the same quality, saves about 17 hours a year.

**2. Let one part fail without the rest.** A dashboard that reads a stored gold table doesn't need the source system to be alive. If ingestion is down for two hours, people see numbers that are two hours old. For most reports, that isn't an outage at all.

This changes the promise. You stop saying "always available" and start saying "available 99.9% of the time, with data no more than four hours old". The second one is something you can design and measure.

**3. Double the weakest part.** Two independent copies at 99.9% are both down only 0.0001% of the time, on paper. In practice, copies share a network, a region, a login service or a bad release, so they fail together more often than the formula says. Doubling also costs money every month. Leave it until the first two are done.

## Two promises, not one

A data platform can fail in two ways, and users care about them differently:

- **Nobody can open it.** This is availability.
- **It opens, and the numbers are old or wrong.** This is freshness and quality.

The second is more dangerous, because nobody notices. A dashboard that shows yesterday's total with today's date looks perfectly healthy to a monitoring tool.

So write down both, and put the time of the last successful load on the dashboard itself. It costs one text box, and it turns a silent failure into a visible one.

## Before your next design review

Draw the path from the source to the person, and count the boxes that must all work at the same moment. Multiply their targets. If you don't know a target, write 99.5% and see what happens.

Then compare the result with what has been promised. It is a pleasant conversation to have before the first outage, and a hard one after it.
