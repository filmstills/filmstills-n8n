# Changelog

## 0.1.1

- Stop now stops the node at once: before the next item, during a retry and while it waits for a clip.
- The same search for every input item is sent once and its results come out once, so 50 input items no longer mean 50 identical searches, 50 calls of your plan and 50 copies of the results. This holds for searches, similar shots, shots and films; clips, saves and images are still made for every item. Items that ask for different things are searched one by one, as before.
- README: preview links open for at least a day.

## 0.1.0

First version, for API 1.8.0: search by text, image and line of dialogue, similar shots, images, clips, films and saved shots. Works as a tool for AI agents.
