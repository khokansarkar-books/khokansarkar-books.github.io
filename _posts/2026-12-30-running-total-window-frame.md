---
title: "The running total that jumps: a window default worth knowing"
description: "Two payments on the same day, and both rows show the total of the day. Your SQL is valid, and so is the result. The reason is a default you never wrote. Here is how to control it."
topic: Window functions
image:
  path: /assets/images/running-total-window-frame-social.png
  width: 1200
  height: 630
  alt: "The running total that jumps: a window default worth knowing"
book: databricks-data-engineer-professional
---

You write a running total and check the first rows. Two payments on the same day show the same number, as if both had already happened.

```sql
SELECT id, paid_on, amount,
       sum(amount) OVER (ORDER BY paid_on) AS running_total
FROM payments;
```

| id | paid_on | amount | running_total | You expected |
| --- | --- | --- | --- | --- |
| 1 | 1 Dec | 100 | 100 | 100 |
| 2 | 2 Dec | 50 | **220** | 150 |
| 3 | 2 Dec | 70 | 220 | 220 |
| 4 | 3 Dec | 30 | 250 | 250 |

Row 2 already includes the 70 from row 3.

## The part you did not write

A window function works on a **frame**: the rows it can see from the current row. If you give an `ORDER BY` and no frame, Spark uses [a range that grows up to the current row](https://docs.databricks.com/aws/en/pyspark/reference/classes/window). Written out, your query says this:

```sql
sum(amount) OVER (
  ORDER BY paid_on
  RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
)
```

The word that matters is `RANGE`. It looks at the **value** of `paid_on`, not at the position of the row. "Current row" then means every row with the same date, so rows 2 and 3 always get the same answer.

For a total at the end of each day, that is correct. For a total after each payment, it isn't.

## Fix it with two changes

```sql
sum(amount) OVER (
  ORDER BY paid_on, id
  ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
)
```

`ROWS` counts positions, so the result is 100, 150, 220, 250.

The extra `id` is just as important. With `ROWS` alone, the order of the two payments on 2 December is not fixed. The total can then change from one run to the next, and nobody will be able to repeat your number.

## The same default breaks last_value

This one looks like a bug in the database. You want the last payment beside every row:

```sql
last_value(amount) OVER (ORDER BY paid_on, id)
```

You get 100, 50, 70, 30: each row's own amount. The frame ends at the current row, so the current row is always the last one it can see. Open the frame to the end:

```sql
last_value(amount) OVER (
  ORDER BY paid_on, id
  ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
)
```

Now every row shows 30.

`first_value` hides the problem, because the frame starts at the first row anyway. That is why people test `first_value`, see the right answer and trust `last_value` too.

## When RANGE is what you want

"The last seven days" is a question about dates, not about rows. Take a small shop with sales of 10 on 1, 2 and 10 December, and nothing on the days between:

| Date | `ROWS BETWEEN 6 PRECEDING AND CURRENT ROW` | `RANGE BETWEEN INTERVAL 6 DAYS PRECEDING AND CURRENT ROW` |
| --- | --- | --- |
| 1 Dec | 10 | 10 |
| 2 Dec | 20 | 20 |
| 10 Dec | **30** | 10 |

On 10 December, `ROWS` goes back to 1 December, because it counts seven rows and there are only three. `RANGE` looks at the calendar and gives the right answer. A seven-row frame is a seven-day frame only if every day has exactly one row.

## Which one to use

| You want | Use |
| --- | --- |
| A total after each event | `ROWS`, with a unique column at the end of `ORDER BY` |
| A total at the end of each day | `RANGE`, and write it out |
| The last N days | `RANGE` with an interval |
| The last N events | `ROWS` |
| The last value in the group | A frame that ends with `UNBOUNDED FOLLOWING` |

## How an exam might ask it

> A running balance shows the same value for all transactions of one day. The engineer needs a separate value for each transaction. What should change?

Choose the answer with a `ROWS` frame and a unique sort order. An option that only adds `PARTITION BY` starts a new total for each group and leaves equal dates as they were.

My advice is to always write the frame, even when you want the default. It takes one line, and the next person can see that you meant it.
