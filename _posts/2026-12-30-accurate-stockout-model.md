---
title: "The 97% accurate model that never finds a stockout"
description: "When a problem is rare, a model can be right almost every time by always saying no. Here is how to see through the accuracy figure, with 1,000 example predictions and three better questions."
topic: Predictive models
image:
  path: /assets/images/accurate-stockout-model-social.png
  width: 1200
  height: 630
  alt: "The 97% accurate model that never finds a stockout"
book: databricks-ai-bi
---

A colleague shows you a model that predicts which products will be out of stock tomorrow. It is 97% accurate. Would you use it?

Here is the complete model:

```python
def will_run_out(product):
    return False
```

On an ordinary day, about 3% of products run out. So a model that always says "no" is right 97% of the time.

## What accuracy hides

Accuracy treats every correct answer as equal. "This product is fine" is correct 970 times out of 1,000, and nobody needed a model for it. The 30 stockouts are the reason for the project, and they hardly change the score.

Compare that with a real model, on the same 1,000 products:

| | Always "no" | Real model |
| --- | --- | --- |
| Products flagged | 0 | 70 |
| Stockouts found, out of 30 | 0 | 21 |
| False alarms | 0 | 49 |
| **Accuracy** | **97.0%** | **94.2%** |

The useful model has the lower accuracy. If accuracy decides, you will throw it away and keep the one line of code.

## Two questions that help

**Of all the stockouts, how many did we find?** 21 of 30, or 70%. This is called *recall*.

**When we raise an alarm, how often are we right?** 21 of 70, or 30%. This is called *precision*.

You can nearly always improve one by giving up some of the other. Flag more products, and you find more stockouts with more false alarms. No formula can tell you the right balance, because it depends on what happens next.

## So ask what an alarm costs

Suppose that a person checks each flagged product, which takes five minutes and costs about 3. A stockout that nobody prevents loses about 40 in sales.

- Checking 70 products costs 210.
- Preventing 21 stockouts saves up to 840.

Two out of three alarms are wrong, and the model still pays for itself. A precision of 30% sounds poor, and here it is fine.

Change the action, and the answer changes. If each alarm sends an express delivery that costs 60, the same model loses money every day.

This also gives you a natural limit. If the team can check 50 products each morning, the question becomes: "How many real stockouts are in the 50 that we flag first?" That is easier to explain than any score.

## Beat something simple

Always compare a model with the rule that people would use without it. For stock, this is a good one:

> Flag a product if today's stock is less than the average of two days' sales.

If your model finds 21 stockouts and the rule finds 20, keep the rule. It needs no training, and anyone can explain it. If the rule finds 9, your model has earned its place.

## Test it on the future

There is another way to get a wonderful score by accident. If you split your data **at random**, the model trains on Wednesday and is tested on Tuesday. It has already seen the week it is being tested on.

In real life it never gets to see tomorrow. So train on the months up to October, and test on November. Then train up to November, and test on December. The score usually goes down, and it is the one you will get in production.

Look at the columns as well. "Emergency order placed" is an excellent predictor of a stockout, because it is entered after somebody has noticed. Ask of each column: would we have known this the evening before?

## What to put in the report

> On 1,000 products a day, the model flags 70. It finds 21 of the 30 that run out. A simple rule finds 9. Checking the flagged products takes about six hours.

The figures here are invented for the example. The form is what I would keep. It has no word that needs explaining, and a store manager can decide with it.

And it has one figure that accuracy would never have shown: the nine that you still miss.
