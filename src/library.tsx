import type {
  LibraryProject,
  PluginProjects,
  ProjectLibraryView,
} from "@chatcut/plugin";

import { Button } from "@chatcut/ui/button";
import { Checkbox } from "@chatcut/ui/checkbox";
import { Input } from "@chatcut/ui/input";
import { useEffect, useMemo, useState } from "react";

import type { CatalogMutation } from "./store";

import {
  empty,
  type Filter,
  groupProjects,
  matches,
  normalizeCategory,
  type Rows,
  toggle,
} from "./tags";

type Props = {
  categories: readonly string[];
  filter: Filter;
  projects: PluginProjects;
  rows: Rows;
  setFilter: (next: Filter | ((current: Filter) => Filter)) => void;
  t: (key: string) => string;
  transact: (mutation?: CatalogMutation) => Promise<boolean>;
  view: ProjectLibraryView;
};

export function dot(tag: string) {
  const hue = [...tag].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 360, 0);
  return (
    <span
      aria-hidden="true"
      style={{
        background: tag ? "hsl(" + hue + " 58% 55%)" : "var(--text-tertiary)",
        borderRadius: "50%",
        display: "inline-block",
        flex: "none",
        height: 7,
        width: 7,
      }}
    />
  );
}

export function Library({
  categories,
  filter,
  projects,
  rows,
  setFilter,
  t,
  transact,
  view,
}: Props) {
  const [catalog, setCatalog] = useState<readonly LibraryProject[]>([]);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<"manage" | "board" | null>(null);
  const [search, setSearch] = useState("");
  const [newName, setNewName] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [assigning, setAssigning] = useState<string | null>(null);
  const [assignSearch, setAssignSearch] = useState("");
  const [onlyUntagged, setOnlyUntagged] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    let request = 0;
    function load() {
      const token = ++request;
      projects.list().then(
        (list) => {
          if (request === token) {
            setCatalog(list);
            setFailed(false);
          }
        },
        () => {
          if (request === token) setFailed(true);
        },
      );
    }
    const stop = projects.subscribe(load);
    load();
    return () => {
      request++;
      stop();
    };
  }, [projects]);

  const groups = useMemo(
    () => groupProjects(catalog, rows, categories),
    [catalog, rows, categories],
  );

  useEffect(() => {
    const available = new Set(groups.map(([tag]) => tag));
    setFilter((current) => {
      if (current.mode === "untagged" && !available.has("")) return empty;
      const tags = current.tags.filter((tag) => available.has(tag));
      return tags.length === current.tags.length ? current : { ...current, tags };
    });
  }, [groups, setFilter]);

  const active = filter.tags.length > 0 || filter.mode === "untagged";

  useEffect(() => {
    if (active) return view.setFilter(({ id }) => matches(rows[id], filter));
  }, [active, filter, rows, view]);

  const label =
    filter.mode === "untagged"
      ? t("未分类")
      : filter.tags.length
        ? filter.tags.join(filter.mode === "all" ? " + " : " / ")
        : t("项目分类");

  const count = catalog.filter((p) => matches(rows[p.id], filter)).length;
  const term = search.trim().toLocaleLowerCase();

  const displayed = mode
    ? groups.flatMap(([tag, items]) => {
        const name = tag || t("未分类");
        if (!term) return [{ list: items, name, tag }];
        const matchedName = name.toLocaleLowerCase().includes(term);
        const list = matchedName
          ? items
          : items.filter((p) => p.name.toLocaleLowerCase().includes(term));
        return matchedName || list.length ? [{ list, name, tag }] : [];
      })
    : [];

  const close = () => {
    setMode(null);
    setSearch("");
    setNewName("");
    setFormError("");
    setRenaming(null);
    setRenameDraft("");
    setDeleting(null);
    setAssigning(null);
    setAssignSearch("");
    setOnlyUntagged(false);
  };

  function choose(tag: string) {
    setFilter(tag ? { mode: "any", tags: [tag] } : { mode: "untagged", tags: [] });
    close();
  }

  function openAssign(category: string) {
    setAssigning(category);
    setAssignSearch("");
    setOnlyUntagged(false);
    setFormError("");
    setRenaming(null);
    setDeleting(null);
    setSelectedIds(
      catalog.filter((p) => (rows[p.id] ?? []).includes(category)).map((p) => p.id),
    );
  }

  async function handleCreate() {
    const clean = normalizeCategory(newName);
    if (!clean) {
      setFormError(t("分类名无效"));
      return;
    }
    setBusy(true);
    setFormError("");
    const ok = await transact({ type: "createCategory", name: clean });
    setBusy(false);
    if (ok) {
      setNewName("");
    } else {
      setFormError(t("失败"));
    }
  }

  async function handleRename(from: string) {
    const clean = normalizeCategory(renameDraft);
    if (!clean) {
      setFormError(t("分类名无效"));
      return;
    }
    if (clean === from) {
      setRenaming(null);
      setRenameDraft("");
      return;
    }
    setBusy(true);
    setFormError("");
    const ok = await transact({ type: "renameCategory", from, to: clean });
    setBusy(false);
    if (ok) {
      setFilter((current) => ({
        ...current,
        tags: [...new Set(current.tags.map((tag) => (tag === from ? clean : tag)))],
      }));
      setRenaming(null);
      setRenameDraft("");
    } else {
      setFormError(t("失败"));
    }
  }

  async function handleDelete(name: string) {
    setBusy(true);
    setFormError("");
    const ok = await transact({ type: "deleteCategory", name });
    setBusy(false);
    if (ok) {
      setDeleting(null);
      setFilter((current) => ({
        ...current,
        tags: current.tags.filter((tag) => tag !== name),
      }));
    } else {
      setFormError(t("失败"));
    }
  }

  async function handleAssignSave() {
    if (!assigning) return;
    setBusy(true);
    setFormError("");
    const ok = await transact({
      type: "assignCategory",
      category: assigning,
      projectIds: selectedIds,
    });
    setBusy(false);
    if (ok) {
      setAssigning(null);
      setAssignSearch("");
      setOnlyUntagged(false);
    } else {
      setFormError(t("失败"));
    }
  }

  const assignCandidates = useMemo(() => {
    if (!assigning) return [];
    const q = assignSearch.trim().toLocaleLowerCase();
    return catalog.filter((project) => {
      if (q && !project.name.toLocaleLowerCase().includes(q)) return false;
      if (onlyUntagged) {
        const existing = rows[project.id] ?? [];
        const isUnassigned =
          existing.length === 0 || (existing.length === 1 && existing[0] === assigning);
        if (!isUnassigned && !selectedIds.includes(project.id)) return false;
      }
      return true;
    });
  }, [assigning, assignSearch, catalog, onlyUntagged, rows, selectedIds]);

  const singleDotTag =
    filter.mode !== "untagged" && filter.tags.length === 1 ? filter.tags[0] : null;

  return (
    <>
      <Button
        onClick={() => setMode("manage")}
        size="compact"
        title={label}
        variant={active ? "secondary" : "outline"}
      >
        {singleDotTag ? (
          dot(singleDotTag)
        ) : (
          <svg
            aria-hidden="true"
            fill="none"
            height="14"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.4"
            viewBox="0 0 16 16"
            width="14"
          >
            <path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h2.9l1.3 1.5h4.8A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5Z" />
          </svg>
        )}
        <span
          style={{
            maxWidth: 136,
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {label}
        </span>
        {active && <span className="pt-count-pill">{count}</span>}
      </Button>
      {active && (
        <Button
          aria-label={t("清除筛选")}
          onClick={() => setFilter(empty)}
          size="icon-sm"
          variant="ghost"
        >
          ×
        </Button>
      )}
      {mode && (
        <dialog
          className="pt-dialog bg-surface-overlay text-text-primary border-divider rounded-lg border shadow-xl"
          onCancel={close}
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          style={{
            width: assigning ? 560 : mode === "board" ? 900 : 580,
          }}
        >
          <style>{styles}</style>
          {assigning ? (
            <>
              <header>
                <Button
                  disabled={busy}
                  onClick={() => {
                    setAssigning(null);
                    setFormError("");
                  }}
                  size="dense"
                  variant="ghost"
                >
                  ← {t("返回")}
                </Button>
                <span className="pt-assign-title">
                  {dot(assigning)}
                  <strong>{assigning}</strong>
                </span>
                <span className="pt-spacer" />
                <span className="text-text-secondary pt-meta">
                  {t("已选数量")} {selectedIds.length} / {catalog.length}
                </span>
                <Button
                  aria-label={t("关闭")}
                  onClick={close}
                  size="icon-sm"
                  variant="ghost"
                >
                  ×
                </Button>
              </header>
              <div className="pt-row">
                <Input
                  aria-label={t("搜索项目")}
                  autoFocus
                  onChange={(e) => setAssignSearch(e.target.value)}
                  placeholder={t("搜索项目")}
                  value={assignSearch}
                />
                <Button
                  aria-pressed={onlyUntagged}
                  onClick={() => setOnlyUntagged((v) => !v)}
                  size="compact"
                  variant={onlyUntagged ? "secondary" : "outline"}
                >
                  {t("仅看未分类")}
                </Button>
              </div>
              <div className="pt-row pt-assign-toolbar">
                <Button
                  disabled={busy || !assignCandidates.length}
                  onClick={() =>
                    setSelectedIds((prev) => [
                      ...new Set([...prev, ...assignCandidates.map((p) => p.id)]),
                    ])
                  }
                  size="dense"
                  variant="ghost"
                >
                  {t("全选当前")}
                </Button>
                <Button
                  disabled={busy || !selectedIds.length}
                  onClick={() => setSelectedIds([])}
                  size="dense"
                  variant="ghost"
                >
                  {t("清空")}
                </Button>
              </div>
              <div className="pt-checklist">
                {assignCandidates.map((project) => {
                  const checked = selectedIds.includes(project.id);
                  const otherTags = (rows[project.id] ?? []).filter(
                    (tag) => tag !== assigning,
                  );
                  return (
                    <label
                      className="pt-check-row"
                      data-checked={checked ? "true" : undefined}
                      key={project.id}
                    >
                      <Checkbox
                        checked={checked}
                        disabled={busy}
                        onCheckedChange={() =>
                          setSelectedIds((prev) => toggle(prev, project.id))
                        }
                      />
                      <span className="pt-check-name" title={project.name}>
                        {project.name}
                      </span>
                      {!!otherTags.length && (
                        <span className="pt-check-tags">
                          {otherTags.slice(0, 2).map((tag) => (
                            <span className="pt-mini-pill" key={tag}>
                              {dot(tag)}
                              {tag}
                            </span>
                          ))}
                        </span>
                      )}
                    </label>
                  );
                })}
                {!assignCandidates.length && (
                  <span className="text-text-secondary pt-empty-box">
                    {t("暂无结果")}
                  </span>
                )}
              </div>
              {formError && <span role="alert">{formError}</span>}
              <footer>
                <span className="pt-spacer" />
                <Button
                  disabled={busy}
                  onClick={() => {
                    setAssigning(null);
                    setFormError("");
                  }}
                  variant="ghost"
                >
                  {t("取消")}
                </Button>
                <Button
                  disabled={busy}
                  onClick={() => void handleAssignSave()}
                  size="compact"
                >
                  {t("保存归类")}
                </Button>
              </footer>
            </>
          ) : (
            <>
              <header>
                <strong>{t("项目分类")}</strong>
                <span className="pt-spacer" />
                {(["manage", "board"] as const).map((m) => (
                  <Button
                    key={m}
                    onClick={() => {
                      setMode(m);
                      setRenaming(null);
                      setDeleting(null);
                    }}
                    size="dense"
                    variant={mode === m ? "secondary" : "ghost"}
                  >
                    {t(m === "manage" ? "分类管理" : "分类看板")}
                  </Button>
                ))}
                <Button
                  aria-label={t("关闭")}
                  onClick={close}
                  size="icon-sm"
                  variant="ghost"
                >
                  ×
                </Button>
              </header>
              <form
                className="pt-create-bar"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleCreate();
                }}
              >
                <Input
                  aria-label={t("新建分类")}
                  disabled={busy}
                  maxLength={32}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (formError) setFormError("");
                  }}
                  placeholder={t("新建分类")}
                  value={newName}
                />
                <Button disabled={busy || !newName.trim()} size="compact" type="submit">
                  + {t("创建")}
                </Button>
              </form>
              <Input
                aria-label={t("搜索")}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("搜索")}
                value={search}
              />
              {formError && <span role="alert">{formError}</span>}
              {failed ? (
                <span role="alert">{t("读取失败")}</span>
              ) : mode === "board" ? (
                <div className="pt-board">
                  {displayed.map(({ list, name, tag }) => (
                    <section key={tag}>
                      <div className="pt-col-head">
                        <button
                          className="pt-column"
                          onClick={() => choose(tag)}
                          title={t("只看分类")}
                          type="button"
                        >
                          {dot(tag)}
                          <strong>{name}</strong>
                          <span className="pt-spacer" />
                          <span className="pt-meta">{list.length}</span>
                        </button>
                        {tag && (
                          <Button
                            aria-label={`${t("归入项目")} · ${name}`}
                            disabled={busy}
                            onClick={() => openAssign(tag)}
                            size="icon-sm"
                            title={t("归入此分类")}
                            variant="ghost"
                          >
                            +
                          </Button>
                        )}
                      </div>
                      {list.length ? (
                        <>
                          {list.slice(0, term ? list.length : 6).map((p) => (
                            <button
                              className="pt-card"
                              key={p.id}
                              onClick={() =>
                                void projects
                                  .open(p.id)
                                  .then(close, () => setFailed(true))
                              }
                              title={p.name}
                              type="button"
                            >
                              <span>{p.name}</span>
                              {rows[p.id]?.some((v) => v !== tag) && (
                                <small>
                                  {rows[p.id].filter((v) => v !== tag).join(" · ")}
                                </small>
                              )}
                            </button>
                          ))}
                          {!term && list.length > 6 && (
                            <Button
                              onClick={() => choose(tag)}
                              size="dense"
                              variant="ghost"
                            >
                              {t("查看全部")} · {list.length}
                            </Button>
                          )}
                        </>
                      ) : (
                        tag && (
                          <button
                            className="pt-empty-col"
                            disabled={busy}
                            onClick={() => openAssign(tag)}
                            type="button"
                          >
                            + {t("归入此分类")}
                          </button>
                        )
                      )}
                    </section>
                  ))}
                </div>
              ) : (
                <>
                  <div className="pt-row">
                    {(["any", "all"] as const).map((m) => (
                      <Button
                        key={m}
                        onClick={() => setFilter({ ...filter, mode: m })}
                        size="dense"
                        variant={filter.mode === m ? "secondary" : "ghost"}
                      >
                        {t(m === "any" ? "任一分类" : "全部命中")}
                      </Button>
                    ))}
                    <span className="pt-spacer" />
                    {active && (
                      <Button
                        onClick={() => setFilter(empty)}
                        size="dense"
                        variant="ghost"
                      >
                        {t("清除筛选")}
                      </Button>
                    )}
                  </div>
                  <div className="pt-cat-list">
                    {displayed.map(({ list, name, tag }) => {
                      const selected = tag
                        ? filter.tags.includes(tag)
                        : filter.mode === "untagged";
                      if (renaming === tag && tag) {
                        return (
                          <form
                            className="pt-cat-row pt-cat-editing"
                            key={tag}
                            onSubmit={(e) => {
                              e.preventDefault();
                              void handleRename(tag);
                            }}
                          >
                            {dot(renameDraft.trim() || tag)}
                            <Input
                              aria-label={t("重命名提示")}
                              autoFocus
                              disabled={busy}
                              maxLength={32}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Escape") {
                                  e.stopPropagation();
                                  setRenaming(null);
                                  setRenameDraft("");
                                }
                              }}
                              placeholder={t("重命名提示")}
                              value={renameDraft}
                            />
                            <Button
                              disabled={busy || !renameDraft.trim()}
                              size="dense"
                              type="submit"
                            >
                              {t("保存")}
                            </Button>
                            <Button
                              disabled={busy}
                              onClick={() => {
                                setRenaming(null);
                                setRenameDraft("");
                              }}
                              size="dense"
                              type="button"
                              variant="ghost"
                            >
                              {t("取消")}
                            </Button>
                          </form>
                        );
                      }
                      if (deleting === tag && tag) {
                        return (
                          <div className="pt-cat-row pt-cat-confirm" key={tag}>
                            <span className="text-text-secondary pt-confirm-text">
                              {t("删除确认")}
                            </span>
                            <Button
                              disabled={busy}
                              onClick={() => void handleDelete(tag)}
                              size="dense"
                              variant="destructive"
                            >
                              {t("删除")}
                            </Button>
                            <Button
                              disabled={busy}
                              onClick={() => setDeleting(null)}
                              size="dense"
                              variant="ghost"
                            >
                              {t("取消")}
                            </Button>
                          </div>
                        );
                      }
                      return (
                        <div
                          className="pt-cat-row"
                          data-selected={selected ? "true" : undefined}
                          key={tag}
                        >
                          <button
                            aria-pressed={selected}
                            className="pt-cat-select"
                            onClick={() =>
                              setFilter(
                                tag
                                  ? {
                                      mode: filter.mode === "all" ? "all" : "any",
                                      tags: toggle(filter.tags, tag),
                                    }
                                  : selected
                                    ? empty
                                    : { mode: "untagged", tags: [] },
                              )
                            }
                            type="button"
                          >
                            {dot(tag)}
                            <span className="pt-cat-name">{name}</span>
                            <span className="pt-cat-count">
                              {list.length} {t("项目数")}
                            </span>
                          </button>
                          {tag && (
                            <div className="pt-cat-actions">
                              <Button
                                disabled={busy}
                                onClick={() => openAssign(tag)}
                                size="dense"
                                variant="outline"
                              >
                                {t("归入项目")}
                              </Button>
                              <Button
                                disabled={busy}
                                onClick={() => {
                                  setDeleting(null);
                                  setRenaming(tag);
                                  setRenameDraft(tag);
                                  setFormError("");
                                }}
                                size="dense"
                                variant="ghost"
                              >
                                {t("重命名")}
                              </Button>
                              <Button
                                disabled={busy}
                                onClick={() => {
                                  setRenaming(null);
                                  setDeleting(tag);
                                  setFormError("");
                                }}
                                size="dense"
                                variant="ghost"
                              >
                                {t("删除")}
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
              {!failed && !displayed.length && (
                <span className="text-text-secondary pt-empty-box">
                  {t("暂无结果")}
                </span>
              )}
              <footer>
                <span className="text-text-secondary">
                  {mode === "board"
                    ? t("看板提示")
                    : groups.every(([tag]) => !tag)
                      ? t("空提示")
                      : t("管理提示")}
                </span>
                <span className="pt-spacer" />
                {mode === "manage" && (
                  <Button onClick={close} size="compact">
                    {t("查看项目")} · {count}
                  </Button>
                )}
              </footer>
            </>
          )}
        </dialog>
      )}
    </>
  );
}

export const styles = `
.pt-dialog{margin:auto;max-width:94vw;max-height:84vh;padding:18px;font-size:13px;white-space:normal;text-align:left;overflow:auto}
.pt-dialog[open],.pt-edit-form{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.pt-dialog::backdrop{background:#0006}
.pt-dialog header,.pt-dialog footer,.pt-row,.pt-column,.pt-chips,.pt-create-bar,.pt-col-head,.pt-assign-title,.pt-cat-actions{display:flex;align-items:center;gap:6px}
.pt-create-bar input,.pt-cat-editing input{flex:1;min-width:0}
.pt-dialog header strong{font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pt-spacer{flex:1}
.pt-dialog footer{font-size:12px;padding-top:4px}
.pt-meta{font-size:12px;color:var(--text-tertiary)}
.pt-count-pill{font-size:11px;opacity:.8}
.pt-chips{flex-wrap:wrap;max-height:28vh;overflow:auto;padding:1px}
.pt-chips button[aria-pressed=true]{border-color:var(--primary);color:var(--primary);background:color-mix(in srgb,var(--primary) 10%,transparent)}
.pt-chips small,.pt-card small{font-size:11px;color:var(--text-tertiary)}
.pt-cat-list,.pt-checklist{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;max-height:42vh;overflow:auto;padding:1px}
.pt-cat-row{display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid var(--divider);border-radius:8px;background:var(--surface-base);transition:border-color .15s,background .15s}
.pt-cat-row[data-selected=true]{border-color:var(--primary);background:color-mix(in srgb,var(--primary) 8%,var(--surface-base))}
.pt-cat-select{display:flex;align-items:center;gap:8px;flex:1;min-width:0;cursor:pointer;text-align:left;background:transparent;border:0;padding:2px 0;color:inherit}
.pt-cat-name{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pt-cat-count{font-size:11px;color:var(--text-tertiary);flex:none}
.pt-cat-actions{flex:none}
.pt-confirm-text{flex:1;font-size:12px}
.pt-board{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(250px,100%),1fr));overflow:auto;gap:12px;max-height:54vh;align-items:start;padding-bottom:4px}
.pt-board section{min-width:0;background:var(--surface-base);border:1px solid var(--divider);border-radius:8px;padding:8px}
.pt-column,.pt-card{width:100%;cursor:pointer;padding:6px 8px;text-align:left;border-radius:6px}
.pt-column{background:transparent;border:0;color:inherit;flex:1;min-width:0}
.pt-column strong,.pt-card span,.pt-card small{white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.pt-card{display:grid;grid-template-columns:minmax(0,1fr);gap:3px;border:1px solid var(--divider);background:var(--background);margin-top:6px;padding:8px}
.pt-column:hover,.pt-card:hover{color:var(--primary);border-color:var(--primary)}
.pt-empty-col{width:100%;margin-top:6px;padding:14px 8px;border:1px dashed var(--divider);border-radius:6px;background:transparent;color:var(--text-secondary);font-size:12px;cursor:pointer;text-align:center}
.pt-empty-col:hover{border-color:var(--primary);color:var(--primary)}
.pt-assign-toolbar{gap:4px;margin-top:-4px}
.pt-check-row{display:flex;align-items:center;gap:8px;padding:7px 10px;border:1px solid var(--divider);border-radius:7px;background:var(--surface-base);cursor:pointer}
.pt-check-row[data-checked=true]{border-color:var(--primary);background:color-mix(in srgb,var(--primary) 8%,var(--surface-base))}
.pt-check-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pt-check-tags{display:flex;gap:4px;flex:none}
.pt-mini-pill{display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--text-secondary);background:var(--background);border:1px solid var(--divider);border-radius:999px;padding:1px 6px}
.pt-empty-box{padding:16px 8px;text-align:center;font-size:12px}
.pt-section-label{font-size:12px;color:var(--text-secondary);margin-bottom:-6px}
`;
