---
title: "The policy said no. The agent said yes"
description: "Your agent read the returns policy and still gave the wrong answer. The exception was in the next chunk. Here is the problem in one short paragraph of text, and three ways to keep rules whole."
topic: Retrieval
image:
  path: /assets/images/chunk-cut-the-policy-in-half-social.png
  width: 1200
  height: 630
  alt: "The policy said no. The agent said yes"
book: databricks-ai-agents
---

A customer writes: "Can I return headphones I have opened? It's been less than 30 days."

The agent looks up the returns policy, quotes it correctly and says yes. The policy says no. Nobody made anything up.

## Look at what the agent was given

Here is an invented policy:

> Returns policy. You can return most items within 30 days of delivery for a full refund. The item must be unused and in its original packaging. Refunds are paid to the original card within five working days. This does not apply to opened headphones, which cannot be returned for hygiene reasons.

Before an agent can search documents, they are cut into chunks. A simple splitter cuts after a fixed number of words:

```python
def chunk(text, size):
    words = text.split()
    return [" ".join(words[i:i + size]) for i in range(0, len(words), size)]
```

With a size of 40, the policy becomes two chunks. The first one ends like this:

> ... within five working days. This does not

And this is all of the second one:

> apply to opened headphones, which cannot be returned for hygiene reasons.

I didn't choose the number to make a point. It was the first one I tried.

## Why the wrong half wins

The question mentions returning, 30 days and headphones. The first chunk is about returns and 30 days. The second mentions headphones, but it doesn't say what "cannot be returned" is an exception to.

I counted the words that each chunk shares with the question. The first scored 5 and the second scored 2. A real search uses embeddings and is much better than counting words, but it has the same difficulty: the exception, on its own, doesn't look like an answer.

The agent then receives a clear rule with no exception, and follows it. A better model would do the same.

## Three fixes, in order

**1. Cut where the author did.** Policies have headings, numbered rules and paragraphs. Split on those, and set a maximum size only for sections that are far too long. A rule and its exception normally share a paragraph, so this alone fixes most cases.

**2. Give each chunk its context.** Put the document title and the section heading at the top of every chunk:

```text
Returns policy 2026 > Exceptions
Opened headphones cannot be returned, for hygiene reasons.
```

Now the chunk makes sense by itself, to the search and to the model.

**3. Overlap the chunks.** Repeat the last sentences of one chunk at the start of the next. It is easy to add and it helps at the edges. It also stores text twice, and it can't help if the exception is three pages away.

For that last case, change the document. If the exceptions are in an appendix, add "see the exceptions for headphones and gift cards" to the main rule. People will be grateful too.

## Test the search on its own

When an agent gives a wrong answer, it is tempting to change the prompt. First find out which half failed.

Write 20 real questions, and next to each one write the sentence that answers it. Then run only the search, and check whether that sentence is in the results.

| The right sentence was | The problem is |
| --- | --- |
| Not retrieved | Chunks, search or the document |
| Retrieved, and the answer is wrong | Prompt or model |

Include five questions whose answer is "no, except...". Those are the ones that chunking breaks, and the ones that cost money when they are wrong.

## Read ten chunks

You can do this today without any tools. Open the table that holds your chunks and read ten of them, at random, as if you knew nothing else.

If you can't tell what a chunk is about, your agent can't either.
