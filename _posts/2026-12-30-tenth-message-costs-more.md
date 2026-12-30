---
title: "Why the tenth message costs three times the first"
description: "Language models don't remember your conversation, so your agent sends all of it again each time. Here is what that does to cost in a long chat, with simple numbers, and what to cut first."
topic: Memory and cost
image:
  path: /assets/images/tenth-message-costs-more-social.png
  width: 1200
  height: 630
  alt: "Why the tenth message costs three times the first"
book: databricks-ai-agents
---

You estimate the cost of your support agent by testing one question. You multiply by the expected number of messages, and the budget looks fine. A month later the bill is three times as high.

Nothing is broken. Your test had one message, and real conversations have ten.

## The model starts from zero every time

A language model has no memory between calls. When a customer sends message ten, your agent sends the model its instructions, the descriptions of its tools, the previous nine questions and answers, and then the new message.

It is like phoning a helpline where each call reaches a new person, and you have to repeat the whole story first.

## Some simple numbers

Suppose that:

- the instructions and tool descriptions take 1,500 tokens
- each customer message takes 100
- each answer takes 300

Then each finished exchange adds 400 tokens to every later call:

```python
fixed, question, answer = 1500, 100, 300
total = 0
for turn in range(1, 21):
    sent = fixed + (turn - 1) * (question + answer) + question
    total += sent
    if turn in (1, 5, 10, 20):
        print(turn, sent, total)
```

| Message | Input tokens for this message | Input tokens so far |
| --- | --- | --- |
| 1 | 1,600 | 1,600 |
| 5 | 3,200 | 12,000 |
| 10 | 5,200 | 34,000 |
| 20 | 9,200 | 108,000 |

If you had multiplied the first message by 20, you would have expected 32,000. The real figure is more than three times that.

These are my example numbers, so put in your own. The shape stays the same: each message costs a bit more than the one before.

## Tools make it steeper

An agent also calls tools, and tool results go into the conversation too. If a lookup returns a customer's last 50 orders as JSON, that can be several thousand tokens. The agent needed one order date. It will now carry the other 49 orders through the rest of the chat.

So start there:

1. **Return less from your tools.** Send the five fields that the agent needs, not the whole record. This is usually the biggest saving, and it often improves the answers, because there is less to get lost in.
2. **Drop old tool results.** Once the agent has answered, it rarely needs the raw data again. Keep the answer and remove the data.
3. **Shorten old messages.** Keep the last few exchanges as they are, and replace the earlier ones with a short summary.
4. **Check for prompt caching.** Many model providers, such as [OpenAI](https://developers.openai.com/api/docs/guides/prompt-caching) and [Anthropic](https://platform.claude.com/docs/en/build-with-claude/prompt-caching), charge less for text at the start of a prompt that they have just seen. It works only if the start doesn't change, so put fixed instructions first and things like today's date last.

## What not to lose

A summary can drop the one detail that matters. "The customer asked about a return" isn't the same as "the customer has already been refused a return for order A-1007".

Keep facts like these outside the conversation, in a small record that you control: the order number, what was decided, what was promised and who approved it. Add that record to each call. It is short, it is exact, and no summary can lose it.

## Measure conversations

A cost per message hides all of this. Look at the cost per **conversation**, and look at the longest 5% on their own.

They are worth reading, and not only for the money. A customer who needs 20 messages usually has a problem that the agent can't solve. Passing that person to a colleague after message eight is cheaper, and it is also kinder.
