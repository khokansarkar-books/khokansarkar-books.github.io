---
title: "Three retries here, three there: 27 calls"
description: "Each layer of your agent retries three times, which sounds careful. Together they send 27 requests to a service that is already struggling. Here is how it happens and where the retry belongs."
topic: Resilience
image:
  path: /assets/images/three-retries-become-twenty-seven-social.png
  width: 1200
  height: 630
  alt: "Three retries here, three there: 27 calls"
book: databricks-production-agents
---

The pricing service slows down on a Monday morning. A minute later it is completely dead. The logs show that its traffic went up many times over, at exactly the wrong moment.

There was no new traffic. It was your own agent, trying to be reliable.

## Multiply, don't add

In a typical agent, several layers can retry, and each was set up by a different person:

- the workflow engine retries a failed step
- the agent's tool code retries a failed call
- the client library retries a failed request, often by default

Each one tries three times. Here is what happens when the service at the bottom doesn't answer:

```python
calls = 0

def service():
    global calls
    calls += 1
    raise TimeoutError

def with_retry(function, attempts=3):
    def wrapped():
        for attempt in range(attempts):
            try:
                return function()
            except TimeoutError:
                if attempt == attempts - 1:
                    raise
    return wrapped

client = with_retry(service)
agent_tool = with_retry(client)
workflow = with_retry(agent_tool)

try:
    workflow()
except TimeoutError:
    print(calls)
```

It prints **27**, for one customer question.

![Three attempts by the workflow, three by the agent and three by the client library become 27 requests to the service](/assets/images/three-retries-become-twenty-seven-diagram.png)

The model can add a fourth layer. When a tool returns an error, the model often decides to call it again. Nobody configured that, so nobody remembers to count it.

## The customer waits, too

Suppose each request waits 10 seconds before it times out. 27 of them take four and a half minutes. The customer left after one.

So the retries hurt the service, and they don't even help the person they were meant for.

## Give the job to one layer

Choose one place that retries, and switch it off in the others. The best place is usually the lowest one that knows whether a repeat is safe. For a read, that is the client. For a payment, it is the tool code that holds the key for the request.

The layers above should get a clear answer: it worked, it failed, or it is unknown. They can then decide what to do, and trying again is only one of the options.

Look at the defaults. Many client libraries retry without being asked. The AWS libraries, for example, make [three attempts by default](https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html) for most services. Search the documentation of each one for "max retries".

## Set a time limit for the whole question

Counting attempts isn't enough, because attempts can be slow. Give the complete task a deadline, for example 20 seconds, and pass on the time that is left:

- 20 seconds left: call the service, and wait 8 at most
- 11 seconds left: one more attempt
- 2 seconds left: stop, and give an honest answer

"I can't get the price right now. I've noted your question and will reply by email" is a good answer after 20 seconds. The correct price after four minutes isn't, because nobody is there to read it.

## Wait differently each time

If 500 conversations fail at the same moment and all wait exactly two seconds, they all come back together. Wait longer after each failure, and add a random part, so that they spread out.

## Know when to stop asking

If the last 20 calls to a service have failed, the next one probably will too. Stop calling it for a minute, tell the agent that the tool isn't available, and then let one request through as a test. This is called a circuit breaker, and it gives the service time to recover.

Some errors should never be retried at all. "Not allowed" and "invalid order number" will be just as true in two seconds.

## Count them once

In a test environment, make one service fail every time. Ask your agent one question, and count the requests that arrive.

If the number surprises you, it is better to learn it this way than on a Monday morning.
