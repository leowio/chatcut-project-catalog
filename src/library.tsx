import type {
  LibraryProject,
  PluginProjects,
  ProjectLibraryView,
} from "@chatcut/plugin";

import { Button } from "@chatcut/ui/button";
import { Input } from "@chatcut/ui/input";
import { useEffect, useMemo, useState } from "react";

import { empty, type Filter, groupProjects, matches, type Rows, toggle } from "./tags";

type Props = {
  projects: PluginProjects;
  rows: Rows;
  t: (key: string) => string;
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
export function Library({ projects, rows, t, view }: Props) {
  const [catalog, setCatalog] = useState<readonly LibraryProject[]>([]);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<"board" | "filter" | null>(null);
  const [filter, setFilter] = useState<Filter>(empty);
  const [search, setSearch] = useState("");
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
  const groups = useMemo(() => groupProjects(catalog, rows), [catalog, rows]);
  useEffect(() => {
    const available = new Set(groups.map(([tag]) => tag));
    setFilter((current) => {
      if (current.mode === "untagged" && !available.has("")) return empty;
      const tags = current.tags.filter((tag) => available.has(tag));
      return tags.length === current.tags.length ? current : { ...current, tags };
    });
  }, [groups]);
  const active = filter.tags.length > 0 || filter.mode === "untagged";
  useEffect(() => {
    if (active) return view.setFilter(({ id }) => matches(rows[id], filter));
  }, [active, filter, rows, view]);
  const label =
    filter.mode === "untagged"
      ? t("未分类")
      : filter.tags.length
        ? filter.tags.join(filter.mode === "all" ? " + " : " / ")
        : t("项目标签");
  const count = catalog.filter((p) => matches(rows[p.id], filter)).length;
  const term = search.trim().toLocaleLowerCase();
  const displayed = mode
    ? groups.flatMap(([tag, items]) => {
        const name = tag || t("未分类");
        const list = name.toLocaleLowerCase().includes(term)
          ? items
          : items.filter((p) => p.name.toLocaleLowerCase().includes(term));
        return list.length ? [{ list, name, tag }] : [];
      })
    : [];
  const close = () => {
    setMode(null);
    setSearch("");
  };
  function choose(tag: string) {
    setFilter(tag ? { mode: "any", tags: [tag] } : { mode: "untagged", tags: [] });
    close();
  }
  return (
    <>
      <Button
        onClick={() => setMode("filter")}
        size="compact"
        title={label}
        variant={active ? "secondary" : "outline"}
      >
        <svg
          aria-hidden="true"
          fill="none"
          height="14"
          stroke="currentColor"
          strokeWidth="1.3"
          viewBox="0 0 16 16"
          width="14"
        >
          <path d="M2 2h6l6 6-6 6-6-6Z" strokeLinejoin="round" />
          <circle cx="5.5" cy="5.5" r="1" />
        </svg>
        <span
          style={{
            maxWidth: 130,
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {label}
        </span>
        {active && <span>{count}</span>}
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
          style={{ width: mode === "board" ? 880 : 500 }}
        >
          <style>{styles}</style>
          <header>
            <strong>{t("项目标签")}</strong>
            <span className="pt-spacer" />
            {(["filter", "board"] as const).map((m) => (
              <Button
                key={m}
                onClick={() => setMode(m)}
                size="dense"
                variant={mode === m ? "secondary" : "ghost"}
              >
                {t(m === "filter" ? "筛选" : "分类看板")}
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
          <Input
            aria-label={t("搜索")}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("搜索")}
            value={search}
          />
          {failed ? (
            <span role="alert">{t("读取失败")}</span>
          ) : mode === "board" ? (
            <div className="pt-board">
              {displayed.map(({ list, name, tag }) => (
                <section key={tag}>
                  <button
                    className="pt-column"
                    onClick={() => choose(tag)}
                    title={t("只看分类")}
                    type="button"
                  >
                    {dot(tag)}
                    <strong>{name}</strong>
                    <span className="pt-spacer" />
                    {list.length}
                  </button>
                  {list.slice(0, term ? list.length : 5).map((p) => (
                    <button
                      className="pt-card"
                      key={p.id}
                      onClick={() =>
                        void projects.open(p.id).then(close, () => setFailed(true))
                      }
                      title={p.name}
                    >
                      <span>{p.name}</span>
                      {rows[p.id]?.some((v) => v !== tag) && (
                        <small>{rows[p.id].filter((v) => v !== tag).join(" · ")}</small>
                      )}
                    </button>
                  ))}
                  {!term && list.length > 5 && (
                    <Button onClick={() => choose(tag)} size="dense" variant="ghost">
                      {t("查看全部")} · {list.length}
                    </Button>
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
                    {t(m === "any" ? "任一标签" : "全部命中")}
                  </Button>
                ))}
                <span className="pt-spacer" />
                <Button onClick={() => setFilter(empty)} size="dense" variant="ghost">
                  {t("清除筛选")}
                </Button>
              </div>
              <div className="pt-chips">
                {displayed.map(({ list, name, tag }) => {
                  const selected = tag
                    ? filter.tags.includes(tag)
                    : filter.mode === "untagged";
                  return (
                    <Button
                      aria-pressed={selected}
                      key={tag}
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
                      size="compact"
                      variant="outline"
                    >
                      {dot(tag)}
                      {name}
                      <small>{list.length}</small>
                    </Button>
                  );
                })}
              </div>
            </>
          )}
          {!failed && !displayed.length && <span>{t("暂无结果")}</span>}
          <footer>
            <span className="text-text-secondary">
              {mode === "board"
                ? t("看板提示")
                : groups.every(([tag]) => !tag)
                  ? t("空提示")
                  : t("筛选提示")}
            </span>
            <span className="pt-spacer" />
            {mode === "filter" && (
              <Button onClick={close} size="compact">
                {t("查看项目")} · {count}
              </Button>
            )}
          </footer>
        </dialog>
      )}
    </>
  );
}

export const styles = `
.pt-dialog{margin:auto;max-width:94vw;max-height:84vh;padding:18px;font-size:13px;white-space:normal;text-align:left;overflow:auto}
.pt-dialog[open],.pt-dialog form{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
.pt-dialog::backdrop{background:#0005}
.pt-dialog header,.pt-dialog footer,.pt-row,.pt-column,.pt-chips{display:flex;align-items:center;gap:6px}
.pt-dialog header strong{font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pt-spacer{flex:1}
.pt-dialog footer{font-size:12px}
.pt-chips{flex-wrap:wrap;max-height:32vh;overflow:auto;padding:1px}
.pt-chips button[aria-pressed=true]{border-color:var(--primary);color:var(--primary);background:color-mix(in srgb,var(--primary) 8%,transparent)}
.pt-chips small,.pt-card small{font-size:11px;color:var(--text-tertiary)}
.pt-board{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(245px,100%),1fr));overflow:auto;gap:12px;max-height:56vh;align-items:start;padding-bottom:4px}
.pt-board section{min-width:0;background:var(--surface-base);border-radius:8px;padding:8px}
.pt-column,.pt-card{width:100%;cursor:pointer;padding:8px;text-align:left}
.pt-column{background:var(--surface-base)}
.pt-column strong,.pt-card span,.pt-card small{white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.pt-card{display:grid;grid-template-columns:minmax(0,1fr);gap:4px;border:1px solid var(--divider);background:var(--background);border-radius:6px;margin-top:6px}
.pt-column:hover,.pt-card:hover{color:var(--primary);border-color:var(--primary)}
`;
