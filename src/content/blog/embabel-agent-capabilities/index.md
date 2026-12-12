---
title: "Embabel Agent Capabilities"
date: 2026-12-12
summary: "Give Embabel agents pictures, speech, transcription, reranking and object detection, with open models on your own GPU"
tags: ["Embabel", "Fornax4j", "AI", "Agents", "Java", "Kotlin"]
---

Models do more than chat and embed. Embabel Agent Capabilities is a new library that gives
[Embabel](https://github.com/embabel/embabel-agent) agents pictures, speech, transcription, reranking and object
detection, with more coming soon.

What a model can do is an interface, so the compiler can check it. A provider is a mix of the capabilities it has, and
an agent asks for the capability, not the provider. The first provider is [Fornax4j](https://fornax4j.org): name a
model from Hugging Face and it runs on your own GPU, inside your JVM. Set one URL and the same agent uses a Fornax4j
Server instead.

```video
stream: ./video/
poster: ./still.jpg
captions: ./captions.vtt
caption: Embabel Agent Capabilities, with Fornax4j
```

## The first five

| Capability | Interface | Fornax4j model |
|---|---|---|
| Make a picture from a description | `ImageGeneration` | `z-image-turbo`, `flux2-klein` |
| Read text aloud | `SpeechSynthesis` | `kokoro` |
| Write down what was said | `Transcription` | `whisper-base.en` |
| Find and box the objects in a picture | `ObjectDetection` | `qwen3-vl-4b` |
| Put passages in order of relevance | `Reranking` | Qwen3-Reranker |

Each comes with an agent tool, ready to hand to an agent, apart from reranking, which is a retrieval step for code.

## Fridge to Table

The sample in the video: photograph your fridge, and the agent works out what you can make. Whisper writes down the
voice note, Qwen3-VL finds and boxes the ingredients, Qwen3-Reranker picks the cooking tips, a hosted chat model plans
the recipe, Kokoro reads it aloud and z-image-turbo draws the dish. A frontier model does the thinking, and small local
models do the seeing, hearing, drawing and speaking.

## Try it

It's incubating, at version 0.1.0. Add the starter from Embabel's repository, on Java 22 or newer; the README has the
setup.

## Links

- [Watch on YouTube](https://youtu.be/TK2qctQRM9w)
- [embabel/embabel-agent-capabilities](https://github.com/embabel/embabel-agent-capabilities)
- [Embabel Agent](https://github.com/embabel/embabel-agent)
- [Fornax4j](https://fornax4j.org)
- [Set up Fedora Linux to feel at home for Mac people](https://github.com/jasperblues/fedora-for-mac-people)

Tell us what your agents should sense next.
