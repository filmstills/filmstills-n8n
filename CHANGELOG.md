# Changelog

## 0.1.1

- Stop now stops the node at once: before the next item, during a retry and while it waits for a clip.
- The same search for every input item is sent once and its answer is reused, so 50 items no longer mean 50 identical searches and 50 calls of your plan. Searches, similar shots, shots and films are reused this way; clips, saves and images are not.
- README: preview links open for at least a day.

## 0.1.0

First version, for API 1.8.0: search by text, image and line of dialogue, similar shots, images, clips, films and saved shots. Works as a tool for AI agents.
