---
title: "A Second Brain, in One File"
date: 2026-12-02
summary: "Anthropic's knowledge graph recipe, built with open source on your own machine"
tags: ["Drivine", "Fornax4j", "Embabel", "Knowledge Graphs", "AI", "Java"]
---

Anthropic's Claude Cookbook shows how to turn documents into a knowledge graph that answers questions, with its sources.
In this video we build that recipe as a second brain: with open source, on your own machine, in one SQLite file.

Four plain-text notes become a graph with Drivine. A small embedding model, run locally with Fornax4j, works out that
"Sensor-X" and "Sensor X" are the same sensor. Then one rule finds a link that no single note states, and shows why.
At the end we look at what production asks for, and where Embabel comes in.

```video
stream: ./video/
poster: ./still.jpg
captions: ./captions.vtt
caption: A second brain, in one file, with Drivine
```

## Links

- The sample project: [liberation-data/drivine-second-brain](https://github.com/liberation-data/drivine-second-brain)
- [Drivine](https://drivine.org) and [Fornax4j](https://fornax4j.org)
- [Dice](https://github.com/embabel/dice): knowledge graphs and reasoning
- [Embabel Agent](https://github.com/embabel/embabel-agent), [Embabel Agent RAG Graph](https://github.com/embabel/embabel-agent-rag-graph) and [Embabel Chat Store](https://github.com/embabel/embabel-chat-store)
- [Embabel Worlds](https://worlds.embabel.com): early access for Mac, Linux and Windows

The recipe follows "Knowledge graph construction with Claude", from Anthropic's Claude Cookbook.
