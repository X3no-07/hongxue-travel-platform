import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api } from "./api";
import { JournalView, buildMapUrl, type SnapshotEntry } from "./journal";
import { EditorSection } from "./editor";
import { formatDateRange } from "./lib";
import yunnanCover from "./assets/yunnan-cover.jpg";

const FIELDS = actionFields<typeof Actions>();

type View = { name: "home" } | { name: "collection"; id: number };
type Tab = "journal" | "edit" | "generate";

function NewCollectionForm({ onCreated }: { onCreated: (id: number) => void }) {
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");

  const create = useMutation({
    mutationFn: async () =>
      await api.createCollection({ name: name.trim(), startDate, endDate }),
    onSuccess: (r) => onCreated(r.id),
    onError: (e) =>
      setError(e instanceof Error ? e.message : "没建上，再试一次"),
  });

  return (
    <form
      className="glass space-y-3 rounded-[var(--radius)] p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) {
          setNameError("先给这个集起个名字");
          return;
        }
        setNameError("");
        setError("");
        create.mutate();
      }}
    >
      <div>
        <label htmlFor="col-name" className="text-sm font-medium">
          集名
        </label>
        <input
          id="col-name"
          {...FIELDS.createCollection.name}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="比如：川西之行"
          className="mt-1 w-full rounded-xl border border-(--border) bg-(--surface) px-3 py-2.5"
        />
        {nameError ? (
          <p className="mt-1 text-sm text-(--accent)">{nameError}</p>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="col-start" className="text-sm font-medium">
            开始日期
          </label>
          <input
            id="col-start"
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="mt-1 w-full rounded-xl border border-(--border) bg-(--surface) px-3 py-2.5"
          />
        </div>
        <div>
          <label htmlFor="col-end" className="text-sm font-medium">
            结束日期
          </label>
          <input
            id="col-end"
            type="date"
            required
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="mt-1 w-full rounded-xl border border-(--border) bg-(--surface) px-3 py-2.5"
          />
        </div>
      </div>
      {error ? <p className="text-sm text-(--accent)">{error}</p> : null}
      <button
        type="submit"
        disabled={create.isPending}
        className="min-h-11 rounded-full bg-(--accent) px-5 text-sm font-medium text-white disabled:opacity-50"
      >
        {create.isPending ? "正在建…" : "建这个集"}
      </button>
    </form>
  );
}

function Home({ open }: { open: (id: number) => void }) {
  const [adding, setAdding] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const collections = useQuery({
    queryKey: ["collections"],
    queryFn: () => api.listCollections({}),
  });
  const remove = useMutation({
    mutationFn: async (id: number) => await api.deleteCollection({ id }),
    onSuccess: () => setConfirmId(null),
    onError: (e) =>
      setError(e instanceof Error ? e.message : "没删掉，再试一次"),
  });

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-8">
      <h1 className="font-song text-4xl font-bold tracking-wide">旅行集</h1>
      <p className="mt-2 text-sm text-(--dim)">
        一趟旅行是一个集。选一个集进去看游记，或者自己添新的集，在集里写、传照片，再一键生成。
      </p>
      {error ? <p className="mt-3 text-sm text-(--accent)">{error}</p> : null}
      <div className="mt-6 space-y-5">
        {collections.isPending ? (
          <p className="text-sm text-(--dim)">正在打开…</p>
        ) : null}
        {(collections.data?.collections ?? []).map((col) => (
          <article
            key={col.id}
            className="glass overflow-hidden rounded-[var(--radius)]"
          >
            <button
              type="button"
              onClick={() => open(col.id)}
              className="block w-full text-left"
              aria-label={`打开${col.name}`}
            >
              {col.cover === "yunnan" ? (
                <img
                  src={yunnanCover}
                  alt="玉龙雪山"
                  className="h-44 w-full object-cover"
                />
              ) : (
                <div className="flex h-28 items-center bg-(--surface) px-5">
                  <span className="font-song text-3xl font-semibold text-(--accent)">
                    {col.name}
                  </span>
                </div>
              )}
              <div className="p-5">
                <h2 className="font-song text-[26px] font-semibold">
                  {col.name}
                </h2>
                <p className="mt-1 text-sm text-(--dim)">
                  {formatDateRange(col.startDate, col.endDate)}
                </p>
                <p className="mt-2 text-sm text-(--dim)">
                  {col.dayCount} 天 · {col.entryCount} 篇 · {col.placeCount}{" "}
                  个地点 · {col.photoCount} 张照片
                  {col.publishedAt ? " · 已生成游记" : ""}
                </p>
              </div>
            </button>
            <div className="flex items-center justify-between border-t border-(--border) px-5 py-2">
              <span className="text-xs text-(--dim)">
                {col.publishedAt
                  ? `正式页生成于 ${col.publishedAt.slice(0, 10)}`
                  : "还没有生成正式页"}
              </span>
              {confirmId === col.id ? (
                <span className="flex items-center gap-2">
                  <span className="text-xs text-(--accent)">
                    删了就没了，确认？
                  </span>
                  <button
                    type="button"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(col.id)}
                    className="min-h-9 rounded-full bg-(--accent) px-3 text-sm font-medium text-white"
                  >
                    确认删除
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmId(null)}
                    className="min-h-9 px-2 text-sm text-(--dim)"
                  >
                    不删了
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmId(col.id)}
                  className="min-h-9 px-2 text-sm text-(--dim)"
                  aria-label={`删除${col.name}`}
                >
                  删除这个集
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      <div className="mt-6">
        {adding ? (
          <NewCollectionForm
            onCreated={(id) => {
              setAdding(false);
              open(id);
            }}
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="min-h-12 w-full rounded-[var(--radius)] border border-dashed border-(--accent) text-sm font-medium text-(--accent)"
          >
            ＋ 新添一个集
          </button>
        )}
      </div>
    </main>
  );
}

function CollectionView({ id, back }: { id: number; back: () => void }) {
  const [tab, setTab] = useState<Tab>("journal");
  const detail = useQuery({
    queryKey: ["collection", id],
    queryFn: () => api.getCollection({ id }),
  });
  const preview = useQuery({
    queryKey: ["preview", id],
    queryFn: () => api.previewJournal({ collectionId: id }),
    enabled: tab === "generate",
  });
  const publish = useMutation({
    mutationFn: async () => await api.publishJournal({ collectionId: id }),
    onSuccess: () => setTab("journal"),
  });
  const ensureMap = useMutation({
    mutationFn: async (args: { entryId: number; mapUrl: string }) =>
      await api.ensureEntryMap(args),
  });
  const askedMaps = useRef(new Set<number>());

  const liveMapKeys = useMemo(() => {
    const map = new Map<number, string | null>();
    for (const e of detail.data?.entries ?? []) map.set(e.id, e.mapBlobKey);
    return map;
  }, [detail.data]);

  const onEnsureMap = (entry: SnapshotEntry) => {
    if (entry.gcjLat == null || entry.gcjLng == null) return;
    if (liveMapKeys.get(entry.id)) return;
    if (askedMaps.current.has(entry.id)) return;
    askedMaps.current.add(entry.id);
    ensureMap.mutate({
      entryId: entry.id,
      mapUrl: buildMapUrl(entry.gcjLat, entry.gcjLng),
    });
  };

  const col = detail.data?.collection;
  const published = detail.data?.published ?? null;
  const blobUrls = detail.data?.blobUrls ?? {};

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-6">
      <button
        type="button"
        onClick={back}
        className="min-h-10 px-1 text-sm text-(--dim)"
      >
        ← 全部的集
      </button>
      {detail.isPending ? (
        <p className="mt-4 text-sm text-(--dim)">正在打开…</p>
      ) : detail.error ? (
        <p className="mt-4 text-sm text-(--accent)">
          这个集没打开，再试一次。
        </p>
      ) : col ? (
        <>
          <h1 className="font-song mt-1 text-3xl font-bold">{col.name}</h1>
          <p className="mt-1 text-sm text-(--dim)">
            {formatDateRange(col.startDate, col.endDate)}
            {col.publishedAt
              ? ` · 正式页生成于 ${col.publishedAt.slice(0, 10)}`
              : ""}
          </p>
          <div className="mt-5 flex gap-2" role="tablist" aria-label="集内视图">
            {(
              [
                ["journal", "游记"],
                ["edit", "编辑"],
                ["generate", "生成游记"],
              ] as [Tab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`min-h-11 rounded-full px-5 text-sm ${
                  tab === key
                    ? "bg-(--accent) font-medium text-white"
                    : "glass text-(--text)"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="mt-6">
            {tab === "journal" ? (
              published ? (
                <JournalView
                  snapshot={published}
                  blobUrls={blobUrls}
                  liveMapKeys={liveMapKeys}
                  onEnsureMap={onEnsureMap}
                />
              ) : (
                <div className="glass rounded-[var(--radius)] p-6 text-center">
                  <p className="text-sm text-(--dim)">
                    这个集还没有正式页。先在「编辑」里写几篇、传些照片，再到「生成游记」里生成。
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab("edit")}
                    className="mt-4 min-h-11 rounded-full bg-(--accent) px-5 text-sm font-medium text-white"
                  >
                    去编辑
                  </button>
                </div>
              )
            ) : null}

            {tab === "edit" && detail.data ? (
              <EditorSection collectionId={id} detail={detail.data} />
            ) : null}

            {tab === "generate" ? (
              <div>
                <div className="glass mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius)] p-4">
                  <p className="text-sm text-(--dim)">
                    下面是按现在的篇和照片生成的预览。满意了就存为正式页，之后在「编辑」里改了内容，重新生成一次就会更新。
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void preview.refetch()}
                      className="min-h-10 rounded-full border border-(--border) px-4 text-sm"
                    >
                      刷新预览
                    </button>
                    <button
                      type="button"
                      disabled={publish.isPending || !preview.data}
                      onClick={() => publish.mutate()}
                      className="min-h-10 rounded-full bg-(--accent) px-4 text-sm font-medium text-white disabled:opacity-50"
                    >
                      {publish.isPending ? "正在保存…" : "保存为正式页"}
                    </button>
                  </div>
                </div>
                {publish.error ? (
                  <p className="mb-3 text-sm text-(--accent)">
                    没保存上，再试一次。
                  </p>
                ) : null}
                {preview.isPending ? (
                  <p className="text-sm text-(--dim)">正在生成预览…</p>
                ) : preview.data ? (
                  <JournalView
                    snapshot={preview.data.snapshot}
                    blobUrls={blobUrls}
                    liveMapKeys={liveMapKeys}
                    onEnsureMap={onEnsureMap}
                  />
                ) : (
                  <p className="text-sm text-(--dim)">
                    预览没出来，先去「编辑」里添几篇再来。
                  </p>
                )}
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </main>
  );
}

export function App() {
  const [view, setView] = useState<View>({ name: "home" });
  const seeded = useRef(false);
  const seed = useMutation({
    mutationFn: async () => await api.seedInitial({}),
  });
  useEffect(() => {
    if (!seeded.current) {
      seeded.current = true;
      seed.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-(--bg) text-(--text)">
      {view.name === "home" ? (
        <Home open={(id) => setView({ name: "collection", id })} />
      ) : (
        <CollectionView id={view.id} back={() => setView({ name: "home" })} />
      )}
    </div>
  );
}
