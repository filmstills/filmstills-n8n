# filmstills for n8n

Official n8n community node for [filmstills](https://filmstills.io/integrations/n8n?utm_source=n8n): search reference shots from real films by description, by image or by a line of dialogue, and get stills and short clips.

![A workflow that finds a line of dialogue and makes a clip of it](docs/workflow.png)

## Installation

Only the owner or an admin of the n8n instance can install community nodes.

**Self-hosted n8n, from the menu.** n8n does not install unverified community nodes unless you allow them: start it with the environment variable `N8N_UNVERIFIED_PACKAGES_ENABLED=true`. Then open **Settings → Community nodes → Install a community node**, enter the name and press **Install**:

```
@filmstills/n8n-nodes-filmstills
```

**Self-hosted n8n, by hand** (also the way for [queue mode](https://docs.n8n.io/integrations/community-nodes/installation-and-management/manual-installation)): run this where n8n runs, then restart it.

```bash
mkdir -p ~/.n8n/nodes && cd ~/.n8n/nodes && npm install @filmstills/n8n-nodes-filmstills
```

**n8n Cloud** takes only nodes verified by n8n. This node is not verified yet.

## Credentials

1. Create an API key at [filmstills.io/account/api](https://filmstills.io/account/api?utm_source=n8n); the free plan includes the API.
2. In n8n add a **Filmstills API** credential and paste the key (`fs_…`). n8n checks it when you save.

## Operations

| Resource | Operation | What it does |
|---|---|---|
| Shot | Search by Text | Finds shots that match a description of the frame |
| | Search by Image | Finds shots that look like an image: a binary file or a public link |
| | Search by Line of Dialogue | Finds where a line is spoken, and the shot on screen at that moment |
| | Get Similar | Finds shots that look like this one, from any film |
| | Get | One shot with its film, its length and its neighbours, and with **People in the Shot** the faces, actors and characters |
| | Get Image | A link to the image, 960 to 1920 px wide, and the file itself with **Download File** |
| | Save | Adds the shot to your saved shots on filmstills.io, and to a folder |
| Clip | Create | Orders a short clip (MP4, WebM or GIF), waits for it and downloads it |
| | Get | The state of a clip you ordered without waiting |
| Film | Get Many | The catalog, with filters and sorting |
| | Get | A film and its numbers: shot length, aspect ratio, palette |
| | Get Best Shots | The best shots of a film, at most two per scene |

Describe in English what one frame shows: people, objects, place, light, framing. Searches can be narrowed by shot size, light, color, faces, aspect ratio, kind, decade and film; **Search by Text** and **Get Best Shots** also by actor, on Pro ×10.

**Simplify** is on by default and keeps the most useful fields. Turn it off to get every field of the [API reference](https://filmstills.io/docs/api?utm_source=n8n).

## Example workflow

[examples/line-to-clip.json](examples/line-to-clip.json) finds a line of dialogue and downloads a clip of the whole line. In n8n choose **Import from File**, then pick your credential in the two Filmstills nodes.

Two things it shows:

- A line can have no clean shot at that moment. Then `placeholder` is `true` and its `shot_id` opens nothing, so filter these lines out before you order a clip.
- To get the whole line and not only the shot, pass `time` and `end` of the line to **Clip → Create → Options → Line Start, Line End**.

## As a tool for AI agents

Connect the node to the **Tool** input of an AI Agent and let the model fill in the description or the line. No extra setting is needed in n8n 3.6.8.

## Good to know

- Image and clip links live for 1 hour. Keep the shot ID, not the link, or use **Download File**.
- `thumbnail_url` and `preview_url` are small pictures for showing to people; they open for at least a day. To get a full-size file, use **Get Image**.
- Search results already carry each shot with its film. Do not call **Get** for every one of them.
- Calls, searches, downloads and clips count against [your plan](https://filmstills.io/pricing?utm_source=n8n). The API takes up to 60 requests a minute and up to 3 searches at a time. When it is busy, the node waits and tries again, twice.

## Compatibility

Tested with n8n 3.6.8. The node has no dependencies.

## Other ways in

- [Python](https://github.com/filmstills/filmstills-python), [JavaScript and TypeScript](https://github.com/filmstills/filmstills-js), [PHP and Laravel](https://github.com/filmstills/filmstills-php)
- [MCP server](https://filmstills.io/api?utm_source=n8n) for Claude, ChatGPT, Cursor and other assistants

## License

MIT, for this node. Film stills belong to their rights holders; see the [terms](https://filmstills.io/terms?utm_source=n8n).
