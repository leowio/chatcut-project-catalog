import "@chatcut/plugin/remote";
import type {
  LibraryProject,
  PluginClientContext,
  ProjectLibraryView,
} from "@chatcut/plugin";

import { Button } from "@chatcut/ui/button";
import { Input } from "@chatcut/ui/input";
import { useEffect, useRef, useState } from "react";

import { promptFor, suggest } from "./agent";
import { dot, Library, styles } from "./library";
import { messages } from "./messages";
import { createTagStore } from "./store";
import {
  MAX_TAG_LENGTH,
  MAX_TAGS_PER_PROJECT,
  mergeCategories,
  split,
  toggle,
} from "./tags";

export const inject = ["contextMenus", "slots", "locale", "remote", "projects"];

export function apply(ctx: PluginClientContext) {
  const { locale, projects, slots } = ctx;
  if (!slots || !locale || !projects) return;
  locale.register("chatcut.project-tags", messages);
  const t = locale.bind("chatcut.project-tags");
  const { useTags, transact, setFilter, toggleCategoryFilter } = createTagStore(ctx);

  function Filter({ view }: { view: ProjectLibraryView }) {
    const { categories, rows, filter, error, loaded } = useTags();
    const [editing, setEditing] = useState<LibraryProject>();
    // The toolbar outlives the native menu and the filtered project tile.
    useEffect(
      () =>
        loaded && !error
          ? ctx.contextMenus?.register({
              id: "edit-tags",
              order: 0,
              resolve: (project) => [
                {
                  icon: { key: "chatcut.project-tags.tag" },
                  id: "edit",
                  label: t("设置分类"),
                  run: () => setEditing(project),
                },
              ],
              target: "project",
            })
          : undefined,
      [loaded, error],
    );
    if (error && !editing)
      return <Button onClick={() => void transact()}>{t("失败")}</Button>;
    return (
      <>
        <Library
          categories={categories}
          filter={filter}
          projects={projects!}
          rows={rows}
          setFilter={setFilter}
          t={t}
          transact={transact}
          view={view}
        />
        {editing && (
          <Edit
            key={editing.id}
            onClose={() => setEditing(undefined)}
            project={editing}
          />
        )}
      </>
    );
  }

  function Labels({ project }: { project: LibraryProject }) {
    const { rows, filter } = useTags();
    const tags = rows[project.id];
    if (!tags?.length) return null;
    return (
      <div style={{ display: "flex", gap: 4, overflow: "hidden" }}>
        {tags.map((tag) => {
          const active = filter.mode !== "untagged" && filter.tags.includes(tag);
          return (
            <button
              aria-pressed={active}
              className="text-ui-caption rounded-control bg-surface-overlay text-text-secondary truncate"
              key={tag}
              onClick={(e) => {
                e.stopPropagation();
                toggleCategoryFilter(tag);
              }}
              style={{
                alignItems: "center",
                border: active ? "1px solid var(--primary)" : "1px solid transparent",
                color: active ? "var(--primary)" : undefined,
                cursor: "pointer",
                display: "inline-flex",
                gap: 4,
                padding: "1px 6px",
              }}
              title={t("停用提示")}
              type="button"
            >
              {dot(tag)}
              {tag}
            </button>
          );
        })}
      </div>
    );
  }

  let activeEditor: PluginClientContext | undefined;

  function Edit({
    onClose,
    project,
  }: {
    onClose?: () => void;
    project: LibraryProject;
  }) {
    const { categories, rows, error, loaded } = useTags();
    const [draft, setDraft] = useState<string | undefined>(() =>
      onClose ? (rows[project.id] ?? []).join(", ") : undefined,
    );
    const editor =
      draft !== undefined &&
      activeEditor?.project?.getSnapshot().projectId === project.id
        ? activeEditor
        : undefined;
    const [saving, setSaving] = useState(false);
    const [instruction, setInstruction] = useState("");
    const [message, setMessage] = useState("");
    const [running, setRunning] = useState(false);
    const job = useRef<AbortController | null>(null);
    const available = draft === undefined ? [] : mergeCategories(categories, rows);
    const tags = split(draft ?? "");
    const invalid =
      tags.length > MAX_TAGS_PER_PROJECT ||
      tags.some((tag) => tag.length > MAX_TAG_LENGTH);
    const currentTags = rows[project.id] ?? [];

    useEffect(() => () => job.current?.abort(), []);

    function close() {
      job.current?.abort();
      job.current = null;
      setRunning(false);
      setMessage("");
      setDraft(undefined);
      onClose?.();
    }

    async function generate() {
      if (!editor?.sessions || !editor.project || job.current) return;
      const controller = new AbortController();
      job.current = controller;
      setRunning(true);
      setMessage("");
      try {
        const suggested = await suggest(
          editor.sessions,
          promptFor(
            editor.project.getSnapshot(),
            [...new Set([...tags, ...available])],
            instruction,
            locale!.getSnapshot().active,
          ),
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setDraft([...new Set([...tags, ...suggested])].join(", "));
        setMessage("已添加");
      } catch (e) {
        if (!controller.signal.aborted) {
          console.error(e);
          setMessage("AI失败");
        }
      } finally {
        if (job.current === controller) {
          job.current = null;
          setRunning(false);
        }
      }
    }

    async function save() {
      if (invalid || saving || running) return;
      setSaving(true);
      const saved = await transact({ type: "save", id: project.id, tags });
      setSaving(false);
      if (saved) close();
    }

    return (
      <>
        {!onClose && (
          <Button
            aria-label={t("项目分类") + " · " + project.name}
            disabled={!loaded && !error}
            onClick={(e) => {
              e.stopPropagation();
              if (error) {
                void transact();
                return;
              }
              setDraft(currentTags.join(", "));
            }}
            size="compact"
            variant="ghost"
          >
            {error ? (
              t("失败")
            ) : currentTags.length ? (
              <>
                {dot(currentTags[0])}
                <span
                  style={{
                    maxWidth: 96,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {currentTags[0]}
                </span>
                {currentTags.length > 1 && (
                  <span style={{ fontSize: 11, opacity: 0.75 }}>
                    +{currentTags.length - 1}
                  </span>
                )}
              </>
            ) : (
              t("分类")
            )}
          </Button>
        )}
        {draft !== undefined && (
          <dialog
            className="pt-dialog bg-surface-overlay text-text-primary border-divider rounded-lg border shadow-xl"
            onCancel={close}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            ref={(el) => {
              if (el && !el.open) el.showModal();
            }}
            style={{ width: 440 }}
          >
            <style>{styles}</style>
            <form
              className="pt-edit-form"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <header>
                <strong title={project.name}>{project.name}</strong>
              </header>
              {!!available.length && (
                <>
                  <span className="pt-section-label">{t("已有分类")}</span>
                  <div className="pt-chips">
                    {available.map((tag) => (
                      <Button
                        aria-pressed={tags.includes(tag)}
                        disabled={saving || running}
                        key={tag}
                        onClick={() => setDraft(toggle(tags, tag).join(", "))}
                        size="dense"
                        type="button"
                        variant="outline"
                      >
                        {dot(tag)}
                        {tag}
                      </Button>
                    ))}
                  </div>
                </>
              )}
              <Input
                aria-label={t("项目分类")}
                autoFocus
                disabled={saving || running}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t("提示")}
                value={draft}
              />
              {editor?.sessions ? (
                <>
                  <div className="pt-row">
                    <Input
                      aria-label={t("偏好")}
                      disabled={running || saving}
                      maxLength={200}
                      onChange={(e) => setInstruction(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          void generate();
                        }
                      }}
                      placeholder={t("偏好")}
                      value={instruction}
                    />
                    <Button
                      disabled={saving}
                      onClick={() => (running ? job.current?.abort() : void generate())}
                      size="compact"
                      type="button"
                      variant="secondary"
                    >
                      {t(running ? "停止" : "建议")}
                    </Button>
                  </div>
                  <span className="text-text-secondary" role="status">
                    {t(running ? "分析" : message || "会话")}
                  </span>
                </>
              ) : (
                !editor && (
                  <Button
                    disabled={saving || draft !== currentTags.join(", ")}
                    onClick={() =>
                      void projects!
                        .open(project.id)
                        .then(close, () => setMessage("读取失败"))
                    }
                    size="dense"
                    type="button"
                    variant="ghost"
                  >
                    {t("打开")}
                  </Button>
                )
              )}
              {message === "读取失败" && <span role="alert">{t(message)}</span>}
              {(invalid || error) && (
                <span role="alert">{t(invalid ? "限制" : "失败")}</span>
              )}
              <footer>
                <span className="pt-spacer" />
                <Button disabled={saving} onClick={close} type="button" variant="ghost">
                  {t("取消")}
                </Button>
                <Button disabled={running || saving || invalid} type="submit">
                  {t("保存")}
                </Button>
              </footer>
            </form>
          </dialog>
        )}
      </>
    );
  }

  slots.inject("contextMenu.icon", () =>
    slots.register(
      { key: "chatcut.project-tags.tag", name: "contextMenu.icon" },
      () => (
        <svg
          aria-hidden="true"
          fill="none"
          height="16"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.7"
          viewBox="0 0 24 24"
          width="16"
        >
          <path d="M3 7a2 2 0 0 1 2-2h4.2l2 2H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
        </svg>
      ),
    ),
  );

  slots.inject("projects.toolbar.actions", () =>
    slots.register({ id: "tag-filter", name: "projects.toolbar.actions" }, Filter),
  );

  slots.inject("projects.item.badges", () =>
    slots.register({ id: "tag-labels", name: "projects.item.badges" }, Labels),
  );

  ctx.inject(["project"], (editor) => {
    activeEditor = editor;
    editor.effect(() => () => {
      activeEditor = undefined;
    });
    slots.inject("editor.header.actions", () =>
      slots.register(
        { id: "current-project-tags", name: "editor.header.actions" },
        () => {
          const { name, projectId: id } = editor.project.getSnapshot();
          return <Edit project={{ id, name }} />;
        },
      ),
    );
  });

  void transact();
}
