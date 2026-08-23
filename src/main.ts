import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";

interface FreeModel {
  id: string;
  name: string;
  provider: string;
  created: number | null;
  context_length: number | null;
  modality: string | null;
  input_modalities: string[];
  output_modalities: string[];
}

interface Snapshot {
  fetched_at_unix: number;
  total_models: number;
  free_count: number;
  models: FreeModel[];
}

interface SnapshotMeta {
  fetched_at_unix: number;
  free_count: number;
}

interface DiffResult {
  added: FreeModel[];
  removed: FreeModel[];
  unchanged_count: number;
}

interface ModelPresence {
  model: FreeModel;
  first_seen: number;
  last_seen: number;
  removed_at: number | null;
  active: boolean;
}

let latest: Snapshot | null = null;
const INTERVAL_SECS = await invoke<number>("get_interval_secs");

const $ = <T extends HTMLElement>(sel: string) =>
  document.querySelector(sel) as T;

const fmtTime = (unix: number): string =>
  new Date(unix * 1000).toLocaleString("zh-CN", { hour12: false });

const fmtTimeShort = (unix: number): string => {
  const d = new Date(unix * 1000);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }
  return d.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });
};

const fmtCtx = (n: number | null): string => {
  if (!n) return "–";
  return n >= 1_000_000
    ? `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`
    : `${Math.round(n / 1000)}K`;
};

function setStatus(msg: string, isError = false): void {
  const el = $("#status-msg");
  el.textContent = msg;
  el.style.color = isError ? "#ff6b6b" : "";
}

/* ---------------- segmented control ---------------- */

const segThumb = $("#seg-thumb");

function moveThumb(): void {
  const active = document.querySelector<HTMLElement>(".segment.active");
  if (!active || !segThumb) return;
  segThumb.style.width = `${active.offsetWidth}px`;
  segThumb.style.transform = `translateX(${active.offsetLeft}px)`;
}

function selectTab(tab: string): void {
  document.querySelectorAll<HTMLElement>(".segment").forEach((b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
  });
  for (const view of document.querySelectorAll<HTMLElement>(".view")) {
    view.classList.toggle("hidden", view.id !== `view-${tab}`);
  }
  moveThumb();
}

document.querySelectorAll<HTMLElement>(".segment").forEach((btn) => {
  btn.addEventListener("click", () => selectTab(btn.dataset.tab!));
});

window.addEventListener("resize", moveThumb);
requestAnimationFrame(moveThumb);

/* ---------------- theme ---------------- */

type ThemePref = "auto" | "light" | "dark";
const THEME_KEY = "fr-theme";
const THEME_ICONS: Record<ThemePref, string> = { auto: "◐", light: "○", dark: "●" };
const THEME_NAMES: Record<ThemePref, string> = {
  auto: "跟随系统",
  light: "浅色",
  dark: "深色",
};

function applyTheme(pref: ThemePref): void {
  const root = document.documentElement;
  if (pref === "auto") root.removeAttribute("data-theme");
  else root.dataset.theme = pref;
  const btn = $("#btn-theme");
  btn.textContent = THEME_ICONS[pref];
  btn.title = `外观:${THEME_NAMES[pref]}(点击切换)`;
  localStorage.setItem(THEME_KEY, pref);
}

$("#btn-theme").addEventListener("click", () => {
  const cur = (localStorage.getItem(THEME_KEY) as ThemePref | null) ?? "auto";
  const order: ThemePref[] = ["auto", "light", "dark"];
  applyTheme(order[(order.indexOf(cur) + 1) % order.length]);
});

applyTheme((localStorage.getItem(THEME_KEY) as ThemePref | null) ?? "auto");

/* ---------------- model table ---------------- */

function renderTable(): void {
  if (!latest) return;
  const q = ($("#search") as HTMLInputElement).value.trim().toLowerCase();
  const prov = ($("#filter-provider") as HTMLSelectElement).value;
  const mod = ($("#filter-modality") as HTMLSelectElement).value;
  const sort = ($("#sort-by") as HTMLSelectElement).value;

  let rows = latest.models.filter((m) => {
    if (q && !`${m.name} ${m.id}`.toLowerCase().includes(q)) return false;
    if (prov && m.provider !== prov) return false;
    if (mod && m.modality && !m.modality.includes(mod)) return false;
    return true;
  });

  rows = [...rows].sort((a, b) => {
    switch (sort) {
      case "created-asc": return (a.created ?? 0) - (b.created ?? 0);
      case "name-asc": return a.name.localeCompare(b.name);
      case "ctx-desc": return (b.context_length ?? 0) - (a.context_length ?? 0);
      default: return (b.created ?? 0) - (a.created ?? 0);
    }
  });

  const tbody = $("#model-tbody");
  tbody.innerHTML = "";
  for (const m of rows) {
    const isNew =
      m.created != null && Date.now() / 1000 - m.created < 14 * 86400;
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td class="cell-name">${modelLink(m)}${isNew ? ' <span class="badge-new">NEW</span>' : ""}
        <div class="cell-sub mono">${esc(m.id)}</div></td>
      <td><span class="chip">${esc(m.provider)}</span></td>
      <td class="cell-modality">${modalityCell(m)}</td>
      <td class="num">${fmtCtx(m.context_length)}</td>
      <td class="num">${m.created ? new Date(m.created * 1000).toLocaleDateString("zh-CN") : "–"}</td>
      <td class="cell-open">${openBtn(m)}</td>`;
    tbody.appendChild(tr);
  }
  $("#models-empty").classList.toggle("hidden", rows.length > 0);
}

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string),
  );
}

/* ---------------- modality icons (OpenRouter 官方风格) ---------------- */

const MOD_ICONS: Record<string, string> = {
  text: `<svg viewBox="0 0 16 16" fill="none"><path d="M3 3.5h10M3 6.5h10M3 9.5h6.5M3 12.5h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  image: `<svg viewBox="0 0 16 16" fill="none"><rect x="2" y="3" width="12" height="10" rx="1.6" stroke="currentColor" stroke-width="1.4"/><circle cx="5.9" cy="6.5" r="1.15" fill="currentColor"/><path d="M3.4 12.2l3.3-3.5 2 2.1 2.3-2.6 2.6 4z" fill="currentColor"/></svg>`,
  audio: `<svg viewBox="0 0 16 16" fill="none"><path d="M2.5 6.2v3.6h2.4L8.8 13V3L4.9 6.2H2.5z" fill="currentColor"/><path d="M11 5.3a3.8 3.8 0 010 5.4M12.8 3.5a6.3 6.3 0 010 9" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  video: `<svg viewBox="0 0 16 16" fill="none"><rect x="1.8" y="3.5" width="12.4" height="9" rx="1.8" stroke="currentColor" stroke-width="1.4"/><path d="M6.7 6.1l3.5 1.9-3.5 1.9z" fill="currentColor"/></svg>`,
  file: `<svg viewBox="0 0 16 16" fill="none"><path d="M4.2 2h4.6l3 3v9h-7.6z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M8.8 2v3h3" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>`,
};

const MOD_LABELS: Record<string, string> = {
  text: "文本",
  image: "图像",
  audio: "音频",
  video: "视频",
  file: "文件",
};

function modBadge(kind: string): string {
  const label = MOD_LABELS[kind] ?? kind;
  if (MOD_ICONS[kind]) {
    return `<span class="mod-badge" title="${label}">${MOD_ICONS[kind]}</span>`;
  }
  return `<span class="mod-badge mod-unknown" title="${label}">${esc(kind.charAt(0).toUpperCase())}</span>`;
}

function modalityCell(m: {
  input_modalities: string[];
  output_modalities: string[];
  modality: string | null;
}): string {
  const ins = m.input_modalities.map(modBadge).join("");
  const outs = m.output_modalities.map(modBadge).join("");
  return `<span class="mod-cell" title="${esc(m.modality ?? "")}">${ins}<span class="mod-arrow">→</span>${outs}</span>`;
}

function modelLink(m: FreeModel): string {
  const url = `https://openrouter.ai/${m.id}`;
  return `<span class="model-link" data-url="${esc(url)}" title="在浏览器中打开 OpenRouter 模型页">${esc(m.name)}</span>`;
}

function openBtn(m: FreeModel): string {
  return `<button class="open-btn" data-url="https://openrouter.ai/${esc(m.id)}" title="直达模型页 ↗">↗</button>`;
}

document.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-url]");
  if (el) {
    e.preventDefault();
    openUrl(el.dataset.url!).catch((err) => setStatus(String(err), true));
  }
});

document.addEventListener("input", () => {
  renderTable();
  renderArchive();
});
document.addEventListener("change", () => {
  renderTable();
  renderArchive();
});

function fillFilterOptions(): void {
  if (!latest) return;
  const providers = [...new Set(latest.models.map((m) => m.provider))].sort();
  const modalities = [
    ...new Set(
      latest.models.flatMap((m) =>
        (m.modality ?? "").split(/->|\+/).filter(Boolean),
      ),
    ),
  ].sort();

  const provSel = $("#filter-provider") as HTMLSelectElement;
  const keepProv = provSel.value;
  provSel.innerHTML =
    '<option value="">全部提供方</option>' +
    providers.map((p) => `<option value="${p}">${p}</option>`).join("");
  provSel.value = keepProv;

  const modSel = $("#filter-modality") as HTMLSelectElement;
  const keepMod = modSel.value;
  modSel.innerHTML =
    '<option value="">全部模态</option>' +
    modalities.map((p) => `<option value="${p}">${p}</option>`).join("");
  modSel.value = keepMod;
}

function renderProviderChart(): void {
  if (!latest) return;
  const counts = new Map<string, number>();
  for (const m of latest.models)
    counts.set(m.provider, (counts.get(m.provider) ?? 0) + 1);
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const max = Math.max(...sorted.map(([, c]) => c), 1);
  $("#provider-hint").textContent = `${sorted.length} 家提供方`;
  $("#models-count").textContent = `${latest.free_count} 个模型`;
  $("#provider-chart").innerHTML = sorted
    .map(
      ([p, c]) => `
      <div class="bar-row">
        <span class="bar-label" title="${esc(p)}">${esc(p)}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${(c / max) * 100}%"></div></div>
        <span class="bar-count">${c}</span>
      </div>`,
    )
    .join("");
}

/* ---------------- history & diff ---------------- */

async function loadHistory(): Promise<void> {
  const metas = await invoke<SnapshotMeta[]>("list_snapshots");
  const tl = $("#timeline");
  tl.innerHTML =
    metas.length === 0
      ? '<p class="empty">暂无快照,点击「立即刷新」生成第一条记录。</p>'
      : metas
          .map((m) => {
            const delta = (() => {
              const idx = metas.findIndex((x) => x.fetched_at_unix === m.fetched_at_unix);
              const prevNewer = metas[idx - 1];
              const prevOlder = metas[idx + 1];
              const ref = prevNewer ?? prevOlder;
              if (!ref) return "";
              const d = m.free_count - ref.free_count;
              if (d === 0) return '<span class="delta zero">± 0</span>';
              return d > 0
                ? `<span class="delta up">▲ +${d}</span>`
                : `<span class="delta down">▼ ${d}</span>`;
            })();
            return `
        <div class="timeline-item">
          <span class="tl-time">${fmtTime(m.fetched_at_unix)}</span>
          <span class="tl-count">${m.free_count} 个免费模型</span>
          ${delta}
        </div>`;
          })
          .join("");

  const opts = metas
    .map(
      (m) =>
        `<option value="${m.fetched_at_unix}">${fmtTime(m.fetched_at_unix)}(${m.free_count})</option>`,
    )
    .join("");
  const oldSel = $("#diff-old") as HTMLSelectElement;
  const newSel = $("#diff-new") as HTMLSelectElement;
  oldSel.innerHTML = opts;
  newSel.innerHTML = opts;
  if (metas.length >= 2) {
    oldSel.selectedIndex = Math.min(1, metas.length - 1);
    newSel.selectedIndex = 0;
  }

  // auto-run diff when two snapshots exist and nothing shown yet
  if (metas.length >= 2 && !$("#diff-result").dataset.ran) {
    await runDiff();
  }
}

async function runDiff(): Promise<void> {
  const older = Number(($("#diff-old") as HTMLSelectElement).value);
  const newer = Number(($("#diff-new") as HTMLSelectElement).value);
  if (!older || !newer || older === newer) {
    setStatus("请选择两个不同的快照进行对比");
    return;
  }
  const d = await invoke<DiffResult>("diff_snapshots", { olderTs: older, newerTs: newer });
  $("#diff-result").dataset.ran = "1";
  const row = (m: FreeModel, cls: string) => `
    <div class="diff-item">
      <span class="sign ${cls}">${cls === "add" ? "+" : "−"}</span>
      <span>${modelLink(m)}</span>
      <span class="mono dim">${esc(m.id)}</span>
      ${
        cls === "del"
          ? `<span class="diff-note down">下架确认于 ${fmtTime(newer)}</span>`
          : `<span class="diff-note up">首次发现于 ${fmtTime(newer)}</span>`
      }
    </div>`;
  $("#diff-result").innerHTML = `
    <p class="diff-summary">较旧快照:<span class="up">新增 ${d.added.length}</span> ·
    <span class="down">下架 ${d.removed.length}</span> · 不变 ${d.unchanged_count}</p>
    ${
      d.added.length || d.removed.length
        ? `${d.added.map((m) => row(m, "add")).join("")}${d.removed
            .map((m) => row(m, "del"))
            .join("")}`
        : '<p class="empty">两个快照之间无变化。</p>'
    }`;
}

$("#btn-diff").addEventListener("click", () => runDiff().catch(setStatus));

/* ---------------- archive (模型档案:在架/下架时间) ---------------- */

let presence: ModelPresence[] = [];

async function loadPresence(): Promise<void> {
  presence = await invoke<ModelPresence[]>("get_model_presence");
  renderArchive();
}

function renderArchive(): void {
  const tbody = $("#archive-tbody");
  if (!tbody) return;
  const q = ($("#archive-search") as HTMLInputElement).value.trim().toLowerCase();
  const status = ($("#archive-status") as HTMLSelectElement).value;

  const rows = presence.filter((p) => {
    if (status && (status === "active") !== p.active) return false;
    if (q && !`${p.model.name} ${p.model.id}`.toLowerCase().includes(q))
      return false;
    return true;
  });

  tbody.innerHTML = "";
  for (const p of rows) {
    const tr = document.createElement("tr");
    tr.className = p.active ? "" : "row-removed";
    tr.innerHTML = `
      <td><span class="status ${p.active ? "on" : "off"}" title="${p.active ? "在架" : "已下架"}"></span>${p.active ? "在架" : "已下架"}</td>
      <td class="cell-name">${modelLink(p.model)}
        <div class="cell-sub mono">${esc(p.model.id)}</div></td>
      <td><span class="chip">${esc(p.model.provider)}</span></td>
      <td class="cell-modality">${modalityCell(p.model)}</td>
      <td class="num dim">${fmtTime(p.first_seen)}</td>
      <td class="num dim">${fmtTime(p.last_seen)}</td>
      <td class="num">${p.removed_at ? `<span class="del-time">${fmtTime(p.removed_at)}</span>` : "–"}</td>
      <td class="cell-open">${openBtn(p.model)}</td>`;
    tbody.appendChild(tr);
  }
  $("#archive-empty").classList.toggle("hidden", rows.length > 0);
}

/* ---------------- status bar ---------------- */

function renderStatus(): void {
  if (!latest) return;
  $("#stat-free").textContent = String(latest.free_count);
  $("#stat-total").textContent = String(latest.total_models);
  $("#stat-last").textContent = fmtTimeShort(latest.fetched_at_unix);
  $("#stat-last-wrap").title = `上次抓取:${fmtTime(latest.fetched_at_unix)}`;
  const next = (latest.fetched_at_unix + INTERVAL_SECS) * 1000;
  $("#stat-next").dataset.next = String(next);
  updateCountdown();
}

function updateCountdown(): void {
  const next = ($("#stat-next") as HTMLElement).dataset.next;
  if (!next) return;
  const remainMs = Number(next) - Date.now();
  if (remainMs <= 0) {
    $("#stat-next").textContent = "即将抓取";
    return;
  }
  const h = Math.floor(remainMs / 3600000);
  const m = Math.floor((remainMs % 3600000) / 60000);
  $("#stat-next").textContent =
    h > 0 ? `${h}时${String(m).padStart(2, "0")}分` : `${m}分钟`;
}
setInterval(updateCountdown, 30_000);

/* ---------------- refresh flow ---------------- */

async function applySnapshot(snap: Snapshot): Promise<void> {
  latest = snap;
  fillFilterOptions();
  renderStatus();
  renderProviderChart();
  renderTable();
  await loadHistory();
  await loadPresence();
}

async function initialLoad(): Promise<void> {
  try {
    const snap = await invoke<Snapshot | null>("latest_snapshot");
    if (snap) {
      await applySnapshot(snap);
      setStatus(`已加载本地快照(${fmtTime(snap.fetched_at_unix)})`);
    } else {
      setStatus("本地暂无快照,正在执行首次抓取…");
      await doRefresh();
    }
  } catch (e) {
    setStatus(String(e), true);
  }
}

async function doRefresh(): Promise<void> {
  const btn = $("#btn-refresh") as HTMLButtonElement;
  btn.disabled = true;
  setStatus("正在抓取 OpenRouter 模型列表…");
  try {
    const snap = await invoke<Snapshot>("refresh_now");
    await applySnapshot(snap);
    setStatus(`抓取成功:${snap.total_models} 个模型中 ${snap.free_count} 个免费`);
  } catch (e) {
    setStatus(String(e), true);
  } finally {
    btn.disabled = false;
  }
}

$("#btn-refresh").addEventListener("click", () => doRefresh());

await listen<Snapshot>("snapshot-updated", async (ev) => {
  await applySnapshot(ev.payload);
  setStatus(`后台定时抓取完成(${fmtTime(ev.payload.fetched_at_unix)})`);
});

await listen<string>("fetch-error", (ev) => {
  setStatus(`定时抓取失败:${ev.payload}`, true);
});

await initialLoad();
