---
title: "AI read the invoice. Now make it add up"
description: "AI can turn a PDF invoice into neat columns with one wrong digit inside. Invoices carry their own proof: the numbers must add up. Here are the checks, and the NULL that slips past them."
topic: Document AI
image:
  path: /assets/images/check-ai-invoice-totals-social.png
  width: 1200
  height: 630
  alt: "AI read the invoice. Now make it add up"
book: snowflake-cortex-ai-agents
---

You point `AI_EXTRACT` at a folder of supplier invoices, and back come neat columns: number, date, lines, tax, total. It feels finished.

Then a line of 80.00 comes back as 800.00. The column still looks perfect. A wrong number has the same type as a right one.

The good news is that an invoice can prove itself. The lines add up to the subtotal, and the subtotal and the tax add up to the total. A computer can check that for free.

## Three invoices

After the extraction, save the values in two tables. Here is `invoice_header`:

| invoice_id | subtotal | tax | total |
| --- | --- | --- | --- |
| INV-1 | 1730.00 | 311.40 | 2041.40 |
| INV-2 | 1730.00 | 311.40 | 2041.40 |
| INV-3 | `NULL` | 311.40 | 2041.40 |

The lines are in `invoice_line`. All three invoices really have lines of 1200.00, 450.00 and 80.00. For INV-2, the AI read the last one as 800.00. For INV-3, it did not find the subtotal.

So one invoice is good and two need a person.

## The check that misses one

This looks right:

```sql
SELECT h.invoice_id
FROM invoice_header h
JOIN invoice_line l ON l.invoice_id = h.invoice_id
GROUP BY h.invoice_id, h.subtotal
HAVING ABS(SUM(l.amount) - h.subtotal) > 0.05;
```

It finds INV-2, where the lines add up to 2450.00. It does **not** find INV-3. The subtotal is `NULL`, so the difference is `NULL`, and `NULL > 0.05` is not true. The invoice we know least about passes.

An invoice with no lines at all would pass too, because the join drops it.

## Ask for proof, not for errors

Turn the question round. Do not look for bad invoices. Look for good ones, and send everything else to a person:

```sql
WITH line_totals AS (
  SELECT invoice_id, SUM(amount) AS lines_total
  FROM invoice_line
  GROUP BY invoice_id
),
checked AS (
  SELECT
    h.invoice_id,
    COALESCE(ABS(t.lines_total - h.subtotal) <= 0.05, FALSE)
      AS lines_ok,
    COALESCE(ABS(h.subtotal + h.tax - h.total) <= 0.05, FALSE)
      AS total_ok
  FROM invoice_header h
  LEFT JOIN line_totals t ON t.invoice_id = h.invoice_id
)
SELECT *,
  IFF(lines_ok AND total_ok, 'post', 'review') AS next_step
FROM checked;
```

| invoice_id | lines_ok | total_ok | next_step |
| --- | --- | --- | --- |
| INV-1 | true | true | post |
| INV-2 | false | true | review |
| INV-3 | false | false | review |

`COALESCE(..., FALSE)` is the important part. A check that cannot be done counts as a check that failed. The `LEFT JOIN` keeps an invoice that has no lines, and it goes to review as well.

The 0.05 allows for rounding. Choose a limit that suits your currency.

## Is the confidence score enough?

[`AI_EXTRACT` can return a score](https://docs.snowflake.com/en/sql-reference/functions/ai_extract) for each field with `scores => TRUE`. Use it, but not on its own. A list gets one score for the whole list, so a single bad line can hide in it. A score is also only how sure the model is, and the sum does not care how sure it is.

The same function can return citations, which show where on the page each value was found. Give them to the reviewer, who can then check a number in seconds.

## What the sums cannot tell you

An invoice can add up perfectly and still be wrong. Add checks for these:

- **Paid before.** Look for the same supplier and invoice number in your records.
- **Unknown supplier.** Match the tax number to your supplier list, not to the name on the page.
- **Changed bank details.** Always send this to a person, and confirm with a phone number you already have.
- **Failed document.** Look at the `error` field on every row. A file that could not be read must not disappear.

And even a perfect invoice should be compared with what you ordered and received.

## Check your own process

1. Set one subtotal to `NULL` in a test and run your checks. If the invoice passes, you have the same gap.
2. Count how many invoices go to review each week. A sudden rise often means that a supplier changed its layout.
3. Keep what the reviewer changed. It is the best test data you will ever get.
