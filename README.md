# ChatCut Project Catalog · 项目标签

给 ChatCut 本地项目打标签，用多标签筛选和分类看板整理项目。可以手动分类，也可以让当前项目的 AI 助手提出建议。

## 安装

在 ChatCut 桌面端的插件管理页选择从 GitHub 安装，粘贴以下地址。

```text
https://github.com/whoseJam/chatcut-project-catalog
```

也可以从 [Releases](https://github.com/whoseJam/chatcut-project-catalog/releases/latest) 下载 `.chatcutplugin` 安装。需要支持项目库、项目菜单（`contextMenus` 的 `project` 目标）和插件运行时的桌面版本。仅有相同的 SDK 版本号不能保证菜单可用。

已安装本地版「项目标签」的用户可以下载发布包本地更新。ChatCut 会校验来源，GitHub 安装无法直接覆盖同 ID 的本地安装。插件沿用 `chatcut.project-tags` 和原有标签存储。请只安装可信来源的插件，插件包含在本机执行的 Host 代码。

## 使用

- 项目卡片点「…」或右键选择「编辑标签」。用逗号分隔，也可以点选已有标签。清空后保存即可移除全部标签。
- 在项目页打开「项目标签」，选择任一匹配、全部匹配或未分类。分类看板支持搜索项目和标签。一个项目可出现在多个分类下，点击列标题回到筛选结果。
- 打开项目后从顶部「标签」选择「AI 打标签」。可以填写分类偏好，修改建议后点「保存」。

手动分类无需 AI。请求建议会新建项目会话，将项目名、描述、画面尺寸、部分素材名称和转录摘录、已有标签及分类偏好交给当前 Agent。模型用量和数据处理遵循该 Agent 的设置。标签保存在插件存储中，不修改项目时间线。

## 开发

使用 Node.js 22.18 或更高版本。在仓库根目录运行 `npm ci`。使用 `npm run lint` 检查格式和代码，`npm run format` 格式化，`npm test` 运行测试。GitHub Actions 运行静态检查和单元测试，AI 测试使用模拟会话。

完整检查和构建需要匹配目标桌面版的 ChatCut 插件开发套件。从 `read_plugin_authoring` 找到套件，复制到可写目录，按套件说明安装依赖。回到仓库根目录运行以下命令。

```sh
export CHATCUT_PLUGIN_KIT=/path/to/kit
npm run verify
```

发布时将 `dist/chatcut-project-catalog.chatcutplugin` 作为唯一的插件包上传到对应版本的 GitHub Release。
