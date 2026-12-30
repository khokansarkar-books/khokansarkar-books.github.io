---
title: "Approved once, ticket opened twice"
description: "A LangGraph agent pauses for a human, the human says yes, and the action happens twice. The node starts again from its first line when it resumes. Here is a small test that shows it, and the fix."
topic: Human approval
image:
  path: /assets/images/approved-once-ticket-opened-twice-social.png
  width: 1200
  height: 630
  alt: "Approved once, ticket opened twice"
book: databricks-ai-agents
---

Your support agent may open a ticket only after a person agrees. You add an interrupt, test it, and it pauses exactly where it should. The person says yes.

Now there are two tickets.

## The code that looks right

```python
def review(state):
    ticket = create_ticket("Refund for order A-1007")
    decision = interrupt({"question": "Approve?", "ticket": ticket})
    return {"answer": decision}
```

The idea was reasonable: create a draft ticket, show it to the person, wait for the answer.

I ran this with LangGraph 1.3.6 and a function that counts tickets. After the pause there was one. After the resume there were two.

## Resume means "start this node again"

It is easy to imagine that the program stops at the `interrupt` line and later carries on from there, like a video on pause. It doesn't. LangGraph [runs the node again from its first line](https://docs.langchain.com/oss/python/langgraph/interrupts). When it reaches `interrupt` the second time, the call returns the person's answer and the function continues.

So everything above that line happens twice. If the graph pauses again in the same node, it happens a third time.

![In one node, the ticket is created before the pause and again when the node restarts. With two nodes, the ticket is created once](/assets/images/approved-once-ticket-opened-twice-diagram.png)

Reading a record twice does no harm. Creating a ticket, sending an email or charging a card does.

## Fix it with two nodes

Let one node ask and another one act:

```python
from typing import TypedDict

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt

tickets = []

class State(TypedDict):
    answer: str

def ask(state):
    return {"answer": interrupt({"question": "Open a ticket for order A-1007?"})}

def act(state):
    if state["answer"] == "yes":
        tickets.append("Refund for order A-1007")
    return {}

builder = StateGraph(State)
builder.add_node("ask", ask)
builder.add_node("act", act)
builder.add_edge(START, "ask")
builder.add_edge("ask", "act")
builder.add_edge("act", END)
graph = builder.compile(checkpointer=InMemorySaver())

config = {"configurable": {"thread_id": "conversation-1"}}
graph.invoke({"answer": ""}, config)
graph.invoke(Command(resume="yes"), config)

assert len(tickets) == 1
```

Now only the question is repeated, and a question has no side effects. The assertion passes.

This version is also easier to explain to a security reviewer. Nothing changes in another system before the person has answered.

## The other half of the problem

Two nodes fix the duplicate that comes from resuming. They don't fix the one that comes from failing. If the ticket system accepts the request and the connection drops before the reply arrives, a retry will open a second ticket.

For that, send a key that stays the same for the same decision, for example the conversation ID with the order number. The ticket system, or a small table in front of it, can then recognise the repeat and return the first ticket.

## Two more things to check

- **Don't use the in-memory checkpointer in production.** It is fine for a test like this. When the process restarts, though, every waiting approval is lost. Use one that stores its state in a database.
- **Don't put `interrupt` inside a broad `try`/`except`.** It works by raising a special exception, and your handler would catch it.

## A test worth keeping

Most agent tests check the answer. For any agent that can change something, count the changes too. Run the whole conversation, approve it, and assert that exactly one ticket exists.

Then run it again with "no", and assert that there are none.
