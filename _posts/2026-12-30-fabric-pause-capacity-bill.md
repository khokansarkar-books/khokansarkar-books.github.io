---
title: "The two-hour pause that raised the Fabric bill"
description: "Pausing a Fabric capacity stops the clock, but it also brings forward usage you have not paid for yet. Learn how to work out whether a pause saves money."
topic: Capacity and cost
image:
  path: /assets/images/fabric-pause-capacity-bill-social.png
  width: 1200
  height: 630
  alt: "The two-hour pause that raised the Fabric bill"
book: fabric-unified-analytics
---

Nobody uses the reports between 18:00 and 20:00, so you pause the capacity. Two hours without charges should be two hours saved. Then the cost report shows a spike at 18:00.

The spike is real, and it comes from work that finished hours earlier.

## Why a pause can cost money

Fabric does not charge a heavy job against the minute it ran in. It spreads the usage forward, which Microsoft calls smoothing. Background work, such as pipelines, notebooks and refreshes, is [spread over 24 hours](https://learn.microsoft.com/en-us/fabric/enterprise/throttling).

That is useful. A large load can run at full speed on a small capacity, and its cost is absorbed quietly by the hours that follow.

A pause ends those hours. Fabric adds up the usage that is still waiting and [puts it on your Azure bill](https://learn.microsoft.com/en-us/fabric/enterprise/pause-resume) at once.

![A job finishes at 17:00. Running on, its cost is absorbed over 24 hours. Pausing at 18:00 bills what is left immediately](/assets/images/fabric-pause-capacity-bill-diagram.png)

## Work it out

Take an F8 capacity, which provides 8 capacity units (CUs), paid as you go. The afternoon jobs finish at 17:00 and used **48 CU hours**. Smoothed over 24 hours, that is 2 CU hours in each hour.

You pause at 18:00. One hour has passed, so 46 CU hours are still waiting.

| Pause | Hours off | Saved | Brought forward | Result |
| --- | --- | --- | --- | --- |
| 18:00 to 20:00 | 2 | 16 CU hours | 46 CU hours | **30 more** |
| 18:00 to 08:00 | 14 | 112 CU hours | 46 CU hours | **66 less** |

The rule is short:

```text
saving = (CUs in the SKU x hours paused) - smoothed usage still waiting
```

This is a simplified example. It leaves out interactive queries, which are smoothed over a much shorter time, and it assumes both amounts are charged at the same rate. Your own figures are in the Capacity Metrics app.

## When a pause makes sense

- **Long, regular breaks.** Nights and weekends usually pay for themselves. Lunch breaks usually do not.
- **Pay-as-you-go capacities.** With a reservation you have already committed to the capacity, so switching it off for an evening does not return that money.
- **A capacity that is stuck.** If it is throttled, a pause clears the backlog and it starts fresh when you resume. You pay for the backlog, but people can work again. This is a repair, not a saving.

## Get more from the pause

Move the heavy work **earlier**, not later. In the example, jobs that finish at 09:00 have had nine hours to be absorbed by 18:00, so only 30 CU hours are left instead of 46.

A load that runs just before the pause is the most expensive habit, and an easy one to fall into: "run the big job last, then switch everything off".

Also check who else depends on the capacity. While it is paused, its content is unavailable. A refresh planned for 02:00 does not run, and a report that somebody opens at 22:00 does not load.

## Check your own schedule

1. Open the Capacity Metrics app and find your last pause. Look for the spike in utilisation at that moment.
2. Compare it with the size of your SKU multiplied by the hours it was off.
3. Look at what runs in the two hours before the pause, and move what you can to the morning.
4. Check the Azure bill after a week, not after one night.
