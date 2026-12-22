# ChatCut Project Catalog

English | [中文](README.zh-CN.md)

Organize local ChatCut Desktop projects with custom categories, batch assignment, filtering, a category board, and optional AI suggestions.

![Projects page with category badges and toolbar entry](docs/images/01-projects-overview.png)

## Install

### From GitHub

1. Open **Plugins** in ChatCut Desktop (`Workspace → Plugins`).
2. Choose **Install from GitHub** and paste:

```text
https://github.com/whoseJam/chatcut-project-catalog
```

3. Open the **Projects** page — **Categories** appears in the toolbar.

### From a `.chatcutplugin` package

Download the `.chatcutplugin` file from [Releases](https://github.com/whoseJam/chatcut-project-catalog/releases/latest) and install it locally from the Plugins panel.

> Requires a ChatCut Desktop build with project library slots and project context menus.
>
> Upgrading from `v1.1.x` keeps existing tags under `chatcut.project-tags` and shows them as categories automatically. Because ChatCut checks plugin origin, local installations must be updated with a release package rather than GitHub install.

## Usage

### Create, filter, and manage categories

Click **Categories** in the Projects toolbar to create custom categories (empty categories are kept), filter the native project list by **Any category**, **All selected**, or **Uncategorized**, rename categories across all assigned projects (merging duplicates automatically), or delete a category without affecting any project files.

Clicking a colored badge on any project card filters the Projects page directly without opening the project.

![Category manager dialog](docs/images/02-category-manage.png)

### Assign projects in batch

Click **Assign** on any category row (or `+` on a board column) to add or remove multiple projects at once. Filter the checklist by name or toggle **Uncategorized only**. A project can belong to multiple categories.

![Batch project assignment dialog](docs/images/03-batch-assign.png)

### Category board

Switch to **Board** to browse projects grouped in columns by category, with uncategorized projects at the end. Click a column title to filter the Projects page, or click a card to open the project.

![Category board view](docs/images/04-category-board.png)

### Per-project editing and AI suggestions

- **From Projects**: right-click a project (or open its `…` menu) and choose **Set categories**.
- **From an open Editor**: click the category button in the top bar to edit categories or click **AI suggest** (with optional instructions) to get suggestions from the current project's assistant.

![Editor category dialog with AI suggestions](docs/images/05-editor-category.png)

## Storage & privacy

- Categories and assignments are stored locally in the plugin's own storage domain. Project timelines and media files are never modified, and disabling or removing the plugin leaves projects intact.
- Manual categorization works offline and uses no AI credits. Clicking **AI suggest** starts a project chat and sends the project name, description, resolution, visible asset names, short transcript excerpts, existing categories, and your optional instructions to the active Agent.
- Plugins run host code on your machine. Install only from sources you trust.

## Development

Requires Node.js `>= 22.18.0`.

```sh
npm ci
npm run lint
npm test
```

Full type checking and packaging require a matching ChatCut plugin authoring kit (available via `read_plugin_authoring` from a running Desktop build):

```sh
export CHATCUT_PLUGIN_KIT=/path/to/kit
npm run verify
```

Upload `dist/chatcut-project-catalog.chatcutplugin` as the sole asset on the corresponding GitHub Release.
