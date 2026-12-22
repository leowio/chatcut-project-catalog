# ChatCut 项目分类

[English](README.md) | 中文

给 ChatCut 桌面端本地项目自建分类，支持批量归类、多条件筛选、分类看板，以及在编辑器内按内容获取 AI 分类建议。

![项目页显示彩色分类徽章与顶部项目分类入口](docs/images/01-projects-overview.png)

## 安装

### 从 GitHub 安装

1. 在 ChatCut 桌面端打开 **插件**（工作区 → 插件）。
2. 选择 **从 GitHub 安装**，粘贴以下地址：

```text
https://github.com/whoseJam/chatcut-project-catalog
```

3. 回到 **项目** 页，顶部工具栏会出现 **项目分类** 入口。

### 本地安装包

前往 [Releases](https://github.com/whoseJam/chatcut-project-catalog/releases/latest) 下载 `.chatcutplugin` 文件，在插件管理页选择本地安装。

> 需要支持项目库扩展位和项目右键菜单的 ChatCut 桌面端版本。
>
> 插件沿用 `chatcut.project-tags` 标识和原有本地存储，从 `v1.1.x` 升级会保留已有标签并自动转为分类。ChatCut 会校验插件来源，此前通过本地包安装的用户请继续使用发布包更新，GitHub 安装不会覆盖同 ID 的本地安装。

## 使用

### 新建、筛选与管理分类

点击项目页顶部的 **项目分类**，可以直接新建分类（尚无项目的空分类也会保留），按 **满足任一分类**、**同时满足全部** 或 **未分类** 筛选项目页，也可以行内重命名（同步更新关联项目，重名时自动合并去重）或删除分类（只移除分类标记，不删项目文件）。

在项目页直接点击任意项目上的彩色分类徽章，可以按该分类筛选列表，不会打开项目。

![分类管理面板](docs/images/02-category-manage.png)

### 批量归入项目

点击分类行的 **归入项目**（或看板列标题右侧的 `+`），可以一次勾选多个项目归入或移出该分类，支持按名称搜索和 **仅看未分类**。同一个项目可以同时属于多个分类。

![批量归入项目视图](docs/images/03-batch-assign.png)

### 分类看板

切换到 **分类看板**，按分类分列查看全部项目，未分类项目排在最后。点击列标题回到项目页只看该分类，点击卡片直接打开项目。

![分类看板视图](docs/images/04-category-board.png)

### 单项目设置与 AI 推荐

- **项目页**：右键项目或点击 `…` 菜单，选择 **设置分类**。
- **编辑器内**：点击顶栏分类按钮修改分类，或输入可选偏好后点击 **AI 推荐**，确认后再保存。

![编辑器内设置分类与 AI 推荐](docs/images/05-editor-category.png)

## 存储与隐私

- 分类和归属关系保存在本机插件存储中，不修改项目时间线或素材文件；禁用或卸载插件不影响项目本身。
- 手动分类不调用 AI。点击 **AI 推荐** 会新建一条项目会话，将项目名、描述、画面尺寸、可见素材名、少量转录摘录、已有分类和可选偏好发给当前 Agent，用量与数据处理遵循该 Agent 的设置。
- 插件包含在本机执行的 Host 代码，请只安装可信来源的插件。

## 开发

需要 Node.js `>= 22.18.0`。

```sh
npm ci
npm run lint
npm test
```

完整类型检查和构建需要匹配目标桌面版的 ChatCut 插件开发套件（可通过运行中的桌面端 `read_plugin_authoring` 获取）：

```sh
export CHATCUT_PLUGIN_KIT=/path/to/kit
npm run verify
```

发布时将 `dist/chatcut-project-catalog.chatcutplugin` 作为唯一资产上传到对应版本的 GitHub Release。
