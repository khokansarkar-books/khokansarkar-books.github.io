---
title: "\"How many active customers do we have?\" has three right answers"
description: "Genie can write perfect SQL and still answer a question you didn't ask. Here is one table with three honest definitions of \"active\", and a way to settle them before anyone types a question."
topic: Business meaning
image:
  path: /assets/images/how-many-active-customers-social.png
  width: 1200
  height: 630
  alt: "\"How many active customers do we have?\" has three right answers"
book: databricks-genie-ontology
---

You connect Genie to your customer table, and the managing director asks the first question: "How many active customers do we have?"

Genie answers 4. Sales says 3. Finance also says 3, and it isn't the same three.

Nobody has made a mistake. They are answering different questions with the same words.

## One table, three meanings

Here are five customers, seen on 30 December 2026:

| Customer | Account | Last order | Contract ends |
| --- | --- | --- | --- |
| 1 | active | 20 Dec 2026 | 30 Jun 2027 |
| 2 | active | 1 Feb 2026 | 31 Mar 2027 |
| 3 | active | never | 31 Dec 2027 |
| 4 | closed | 10 Dec 2026 | 15 Dec 2026 |
| 5 | active | 25 Nov 2026 | 1 Dec 2026 |

- **Support** counts open accounts: 1, 2, 3 and 5. That is **4**.
- **Sales** counts people who ordered in the last 90 days: 1, 4 and 5. That is **3**.
- **Finance** counts valid contracts: 1, 2 and 3. That is also **3**.

Only customer 1 is in all three lists.

A column called `account_status` with the value `active` makes the first answer very attractive. A person new to the company would choose it. So will Genie.

## More data won't fix this

It is tempting to add tables until the answer is right. But the missing piece isn't in any table. It is a decision, and it lives in people's heads. Until somebody writes it down, Genie can only guess, and it will guess with confidence.

That is what an *ontology* is for, once you take away the difficult word. It is an agreed list of the things in your business, what they are called, how they are connected and what each word means.

## Start with questions, not with a diagram

Don't begin by modelling the whole company. Collect ten questions that people really ask, as they ask them:

1. How many active customers do we have?
2. Which contracts end next quarter?
3. What did our top ten customers buy last year?

Then go through each one and underline every word that two people could understand differently. In the third, it is *top* (by revenue, or by profit?), *customers* (each branch, or the whole group?) and *last year* (calendar, or financial?).

These underlined words are your work list. Specialists call the questions *competency questions*, because they show what the model must be able to answer. They also tell you when to stop. If no question needs a word, you don't need to define it yet.

## Settle one word at a time

For each word, fill in five lines with the people who use it:

| Line | Example |
| --- | --- |
| **Name** | Active customer |
| **Meaning** | A customer with a contract that is valid today |
| **Rule** | `contract_start <= today AND contract_end >= today` |
| **Also called** | Current customer, live account |
| **Not the same as** | Buying customer: ordered in the last 90 days |

The last line does a surprising amount of work. Sales doesn't lose its number. It gets a name of its own, and the two can stand next to each other in a report without an argument.

Write the owner next to it as well. Somebody must be able to say yes when the rule has to change.

## Then give it to Genie

Put the rule where it runs, and not only where it is described. A measure in a [metric view](https://docs.databricks.com/aws/en/uc-semantics/metric-views/), or a named [SQL expression](https://docs.databricks.com/aws/en/genie-agents/tune-quality) in the Genie Agent, means that "active customers" always uses the same condition. Add a comment to `account_status` too, saying that it is the state of the login and not the definition of an active customer.

Now test it. Ask your question in three ways: "active customers", "current customers" and "how many live accounts have we got?" All three should give the same number.

## If you have one hour

Ask three departments, separately, for the number of active customers today. Don't explain why.

If you get one number, you are in better shape than most. If you get three, you have found the first line of your ontology, and a good reason to write it.
