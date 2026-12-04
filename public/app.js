const $ = (id) => document.getElementById(id);
const state = { cursor: null, editing: null };
let token = ""; // kept in memory only, never stored

async function api(path, opts = {}) {
  const headers = {};
  if (opts.body) headers["Content-Type"] = "application/json";
  const write = opts.method && opts.method !== "GET";
  if (write && token) headers.Authorization = "Bearer " + token;
  const res = await fetch("/api" + path, { ...opts, headers });
  if (res.status === 401 && write) {
    const entered = prompt("This demo is read-only for visitors. Enter the admin password to make changes:");
    if (entered) {
      token = entered.trim();
      const result = await api(path, opts);
      return result;
    }
    token = "";
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = data.error || {};
    const detail = Array.isArray(e.details) ? ": " + e.details.map((d) => `${d.path} ${d.message}`).join("; ") : "";
    throw new Error((e.message || `Request failed (${res.status})`) + detail);
  }
  return data;
}

function el(tag, props = {}, ...children) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...children);
  return n;
}

function card(s) {
  const code = el("code", { textContent: s.code });
  const lang = { cpp: "cpp", "c++": "cpp", "c#": "csharp" }[s.language] || s.language;
  code.className = "language-" + lang;
  if (window.hljs) { try { hljs.highlightElement(code); } catch {} }

  const copy = el("button", { textContent: "Copy" });
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(s.code); copy.textContent = "Copied!"; }
    catch { copy.textContent = "Copy failed"; }
    setTimeout(() => (copy.textContent = "Copy"), 1500);
  };
  const edit = el("button", { textContent: "Edit", onclick: () => openForm(s) });
  const del = el("button", { textContent: "Delete", className: "danger" });
  del.onclick = async () => {
    if (!confirm(`Delete "${s.title}"?`)) return;
    try { await api("/snippets/" + s.id, { method: "DELETE" }); await refresh(); }
    catch (e) { setStatus(e.message, true); }
  };
  const tags = s.tags.map((t) => el("span", { className: "badge tag", textContent: "#" + t, onclick: () => { $("tag").value = t; refresh(); } }));
  return el("article", { className: "card" },
    el("h3", { textContent: s.title }),
    el("div", { className: "meta" }, el("span", { className: "badge lang", textContent: s.language }), ...tags),
    el("p", { textContent: s.description }),
    el("pre", {}, code),
    el("div", { className: "actions" }, copy, edit, del));
}

function setStatus(msg, isError = false) {
  $("status").textContent = msg;
  $("status").className = isError ? "error" : "";
}

async function load(append) {
  const p = new URLSearchParams({ limit: "10" });
  for (const k of ["q", "language", "tag"]) if ($(k).value.trim()) p.set(k, $(k).value.trim());
  if (append && state.cursor) p.set("cursor", state.cursor);
  try {
    const page = await api("/snippets?" + p);
    if (!append) $("list").replaceChildren();
    $("list").append(...page.items.map(card));
    state.cursor = page.nextCursor;
    $("more").hidden = !page.nextCursor;
    setStatus($("list").children.length ? "" : "No snippets found. Try another search or create one.");
  } catch (e) {
    setStatus("Could not load snippets: " + e.message, true);
  }
}

async function loadFilters() {
  try {
    const [langs, tags] = await Promise.all([api("/stats"), api("/tags")]);
    const fill = (sel, items, key) => {
      const cur = sel.value;
      sel.replaceChildren(sel.options[0], ...items.map((i) => el("option", { value: i[key], textContent: `${i[key]} (${i.count})` })));
      sel.value = cur;
    };
    fill($("language"), langs.items, "language");
    fill($("tag"), tags.items, "name");
  } catch { /* filters are optional */ }
}

const refresh = () => Promise.all([load(false), loadFilters()]);

function openForm(s) {
  state.editing = s?.id ?? null;
  $("dlg-title").textContent = s ? "Edit snippet" : "New snippet";
  const f = $("form");
  f.elements.title.value = s?.title ?? ""; f.language.value = s?.language ?? ""; f.description.value = s?.description ?? "";
  f.tags.value = s?.tags.join(", ") ?? ""; f.code.value = s?.code ?? "";
  $("form-error").hidden = true;
  $("dlg").showModal();
}

$("form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  const body = {
    title: f.elements.title.value, language: f.language.value, description: f.description.value, code: f.code.value,
    tags: f.tags.value.split(",").map((t) => t.trim()).filter(Boolean),
  };
  try {
    await api(state.editing ? "/snippets/" + state.editing : "/snippets", {
      method: state.editing ? "PATCH" : "POST", body: JSON.stringify(body),
    });
    $("dlg").close();
    await refresh();
  } catch (e) {
    $("form-error").textContent = e.message;
    $("form-error").hidden = false;
  }
});

let timer;
$("q").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => load(false), 250); });
$("language").onchange = $("tag").onchange = () => load(false);
$("more").onclick = () => load(true);
$("new").onclick = () => openForm(null);
$("cancel").onclick = () => $("dlg").close();
setStatus("Loading...");
refresh();
