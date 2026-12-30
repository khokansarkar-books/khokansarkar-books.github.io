---
title: "Sales rose 12% after the promotion. They rose 10% without it"
description: "A before-and-after comparison gives your promotion the credit for Christmas, the weather and a good month. Here is a fairer way to measure it that needs only four numbers."
topic: Experiments
image:
  path: /assets/images/promotion-sales-rose-anyway-social.png
  width: 1200
  height: 630
  alt: "Sales rose 12% after the promotion. They rose 10% without it"
book: databricks-ai-bi
---

Twenty stores ran a promotion in December. Their sales went from 400 to 448 units a week for each store, a rise of 12%. The marketing team would like to do it in every store.

It was December. What would have happened with no promotion at all?

## Look at the stores that did nothing

You can't run December twice. But other stores had the same month, the same weather and the same customers in a hurry, and no promotion:

| Units per store and week | Before | After | Change |
| --- | --- | --- | --- |
| Stores with the promotion | 400 | 448 | +48 |
| Stores without it | 380 | 418 | +38 |
| **Difference** | | | **+10** |

Most of the rise came to everyone. The promotion can claim about 10 units, and not 48.

This method is called **difference-in-differences**, and that is the whole calculation:

> (after − before, with) − (after − before, without)

In SQL, with one row for each store and period:

```sql
SELECT
    avg(units) FILTER (WHERE promoted AND period = 'after')
  - avg(units) FILTER (WHERE promoted AND period = 'before')
  - avg(units) FILTER (WHERE NOT promoted AND period = 'after')
  + avg(units) FILTER (WHERE NOT promoted AND period = 'before')
  AS promotion_effect
FROM store_periods;
```

## Now the money

Suppose that the promotion took 2 off the price, and that every unit sold got the discount. You gave away 448 × 2 = 896 per store and week, to sell 10 more units.

If you make 15 on each unit before the discount, those 10 units bring in 150. With the first figure, 48 units would bring in 720. Even that is less than the 896 you gave away, but with the second figure nobody needs a long meeting.

## The one thing that must be true

The method assumes that both groups would have moved **in the same way** without the promotion. You can't prove it, but you can test it: plot the two lines for the three months before.

If they go up and down together, the comparison is reasonable. If the promotion stores were already growing faster, the method will give the promotion credit for that too.

This goes wrong in some predictable ways:

- **The best stores were chosen for the promotion.** Then the groups differ from the start.
- **Customers moved.** If a store with the promotion took customers from one without it nearby, sales go up here and down there. The difference looks twice as large as it is.
- **People bought early.** They filled their cupboards in December and buy nothing in January. Keep measuring for a few weeks after the promotion ends.
- **Something else happened in one group**, such as a new competitor or a closed road.

## Is 10 units real?

With 20 stores, 10 units could also be luck. Work out the change for each store separately and look at how much they vary. If the changes in the promotion stores run from −60 to +90, an average of 10 above the others doesn't mean much.

Report a range, such as "between −5 and 25 units", with the average. If the range includes zero, say that you don't know yet. That is a result too, and it is better than a national promotion based on a good December.

## Decide before you start

The best moment for all this is before the promotion:

1. Choose the stores **at random**. Then the groups are alike by design.
2. Write down what you will measure, for how long, and which result would make you go ahead.
3. Leave some stores out on purpose, even if everybody wants to take part.

The third is the hardest, because it feels like losing sales. Those stores are the only ones that can tell you what December would have looked like anyway.
