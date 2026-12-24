// cloud-origin.js
var CLOUD_ORIGIN = "https://shanwai-content.shanwai-journal.workers.dev";

// publish.js
var site = "https://yunfeili7.github.io";
var local = location.origin === "http://127.0.0.1:4319";
var online = location.origin === site && /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(CLOUD_ORIGIN);
var writeKey = /^sw_[a-f0-9]{64}$/;
var uuid = (value) => typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
var postID = (value) => typeof value === "string" && value.startsWith("post-") && uuid(value.slice(5));
var names = { mountain: "\u5C71", sea: "\u6D77", moon: "\u6708" };
var kinds = { article: "\u6587\u7AE0", album: "\u76F8\u518C" };
var MiB = 1024 * 1024;
var maxVideoBytes = 150 * MiB;
var videoChunkBytes = 5 * MiB;
var videoTypes = /* @__PURE__ */ new Set(["video/mp4", "video/webm", "video/quicktime"]);
var panel = document.querySelector("#publish-panel");
var account = document.querySelector("#account");
var gate = document.querySelector("#owner-gate");
var gateForm = document.querySelector("#gate-form");
var gateMessage = document.querySelector("#gate-message");
var gateKey = document.querySelector("#gate-key");
var gateConnect = document.querySelector("#gate-connect");
var main = document.querySelector("#writer-main");
var heading = document.querySelector("#heading");
var session;
var opening;
var onLock;
var publishing = false;
function element(tag, text, cls) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function button(label, handler, cls) {
  const b = element("button", label, cls);
  b.type = "button";
  b.onclick = handler;
  return b;
}
function dialog(title2) {
  const box = element("dialog", null, "pub-modal");
  box.setAttribute("aria-label", title2);
  const heading2 = element("div", null, "pub-heading");
  const close = button("", () => box.close(), "pub-close");
  close.setAttribute("aria-label", "\u5173\u95ED");
  close.innerHTML = '<svg viewBox="0 0 24 24"><use href="#cross"/></svg>';
  heading2.append(element("h2", title2), close);
  box.append(heading2);
  box.addEventListener("close", () => box.remove(), { once: true });
  panel.append(box);
  return box;
}
function lockDesk(message) {
  const active = Boolean(session);
  opening?.abort();
  session?.abort();
  opening = session = null;
  main.hidden = account.hidden = heading.hidden = true;
  for (const box of document.querySelectorAll("dialog[open]")) box.close();
  panel.replaceChildren();
  gateMessage.textContent = message;
  gateKey.value = "";
  gateKey.disabled = local;
  gateConnect.disabled = false;
  gate.hidden = false;
  if (active) onLock?.();
}
function accountInfo() {
  if (!session) return;
  const box = dialog("\u7AD9\u4E3B\u8D26\u53F7");
  box.append(
    element("strong", "@YunfeiLi7"),
    element("p", local ? "\u6B63\u5728\u4F7F\u7528\u672C\u673A\u5199\u4F5C\u53F0\u3002\u5199\u5B8C\u540E\uFF0C\u5173\u95ED\u542F\u52A8\u300C\u5199\u624B\u8BB0.cmd\u300D\u7684\u547D\u4EE4\u7A97\u53E3\u5373\u53EF\u505C\u6B62\u672C\u673A\u670D\u52A1\u3002" : "\u5199\u4F5C\u5BC6\u94A5\u53EA\u5728\u5F53\u524D\u9875\u9762\u6682\u5B58\u3002\u5237\u65B0\u6216\u65AD\u5F00\u540E\u9700\u8981\u91CD\u65B0\u8F93\u5165\uFF0C\u672C\u673A\u8349\u7A3F\u4F1A\u4FDD\u7559\u3002\u8BF7\u52FF\u5C06\u5BC6\u94A5\u5206\u4EAB\u7ED9\u4ED6\u4EBA\u3002")
  );
  if (!local) box.append(button("\u65AD\u5F00\u8FDE\u63A5", () => lockDesk("\u5DF2\u65AD\u5F00\u8FDE\u63A5\u3002\u8BF7\u91CD\u65B0\u8F93\u5165\u5199\u4F5C\u5BC6\u94A5\u3002"), "pub-action"));
  box.showModal();
}
function connect(key) {
  const controller = new AbortController();
  async function request(path, body2) {
    controller.signal.throwIfAborted();
    const headers = local ? { "X-Shanwai": "1" } : { Authorization: "Bearer " + key };
    const reading = path.startsWith("private/"), chunk = path.startsWith("videos/");
    if (body2) headers["Content-Type"] = chunk ? "application/octet-stream" : path === "uploads" ? "image/jpeg" : "application/json";
    const url = (local ? "" : CLOUD_ORIGIN) + "/v1/" + path;
    let response;
    try {
      response = await fetch(url, {
        method: body2 ? "POST" : "GET",
        headers,
        body: body2,
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: local ? "same-origin" : "no-referrer",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(reading ? 9e5 : chunk ? 3e5 : 9e4)])
      });
    } catch {
      if (controller.signal.aborted) throw Error("\u5199\u4F5C\u53F0\u5DF2\u65AD\u5F00\u8FDE\u63A5\u3002");
      if (path === "save") throw Error("\u6682\u65F6\u65E0\u6CD5\u786E\u8BA4\u4FDD\u5B58\u7ED3\u679C\u3002\u8BF7\u5728\u300C\u624B\u8BB0\u7BA1\u7406\u300D\u6838\u5BF9\u540E\u518D\u8BD5\u3002");
      throw Error(local ? "\u8FDE\u63A5\u5931\u8D25\u3002\u8BF7\u68C0\u67E5\u7F51\u7EDC\uFF0C\u5E76\u786E\u8BA4\u300C\u5199\u624B\u8BB0.cmd\u300D\u4ECD\u5728\u8FD0\u884C\u3002" : "\u8FDE\u63A5\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u8BD5\u3002");
    }
    if (!response.ok) {
      const result = await response.json().catch(() => null);
      controller.signal.throwIfAborted();
      if (local && path === "videos" && response.status === 404)
        throw Error("\u672C\u673A\u5199\u4F5C\u670D\u52A1\u9700\u8981\u66F4\u65B0\u3002\u8BF7\u5148\u5B58\u8349\u7A3F\uFF0C\u5173\u95ED\u4E4B\u524D\u7684\u547D\u4EE4\u7A97\u53E3\uFF0C\u91CD\u65B0\u53CC\u51FB\u300C\u5199\u624B\u8BB0.cmd\u300D\u540E\u518D\u4E0A\u4F20\u3002");
      const message = result?.error || "\u8BF7\u6C42\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002";
      if (session?.request === request && [401, 403].includes(response.status)) lockDesk(message);
      throw Object.assign(Error(message), { status: response.status });
    }
    if (reading) {
      const blob = await response.blob().catch(() => null);
      controller.signal.throwIfAborted();
      if (!blob?.size || blob.type !== "image/jpeg" && (!videoTypes.has(blob.type) || blob.size > maxVideoBytes))
        throw Error("\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6\u7167\u7247\u6216\u89C6\u9891\u3002");
      return blob;
    }
    const data = await response.json().catch(() => null);
    controller.signal.throwIfAborted();
    if (chunk) return data;
    if (path === "uploads") {
      if (!uuid(data?.id)) throw Error("\u7167\u7247\u4E0A\u4F20\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002");
    } else if (path === "videos") {
      if (!uuid(data?.id) || data.chunkSize !== videoChunkBytes) throw Error("\u65E0\u6CD5\u5F00\u59CB\u4E0A\u4F20\u89C6\u9891\uFF0C\u8BF7\u91CD\u8BD5\u3002");
    } else if (!Array.isArray(data?.entries) || typeof data.showSamples !== "boolean") {
      throw Error("\u65E0\u6CD5\u8BFB\u53D6\u624B\u8BB0\u5217\u8868\u3002\u8BF7\u5728\u300C\u624B\u8BB0\u7BA1\u7406\u300D\u6838\u5BF9\u540E\u518D\u8BD5\u3002");
    }
    return data;
  }
  return { request, abort() {
    key = "";
    controller.abort();
  } };
}
async function readOwnerPhoto(id2) {
  if (!session) throw Error("\u8BF7\u5148\u9A8C\u8BC1\u7AD9\u4E3B\u8EAB\u4EFD\u3002");
  if (!uuid(id2)) throw Error("\u7167\u7247\u6216\u89C6\u9891\u7F16\u53F7\u65E0\u6548\u3002");
  return session.request("private/" + id2);
}
async function uploadVideo(file, request, progress, label) {
  const { id: id2, chunkSize } = await request("videos", JSON.stringify({ type: file.type, size: file.size }));
  for (let start2 = 0; start2 < file.size; start2 += chunkSize) {
    const end = Math.min(file.size, start2 + chunkSize);
    const result = await request("videos/" + id2 + "/" + start2 / chunkSize, file.slice(start2, end, "application/octet-stream"));
    if (result?.id !== id2) throw Error("\u89C6\u9891\u4E0A\u4F20\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u65B0\u4E0A\u4F20\u3002");
    progress?.(label + " \xB7 " + Math.floor(100 * end / file.size) + "%");
  }
  return id2;
}
async function prepare(entry, previous2, request, progress) {
  const { id: id2, kind: kind2, scene: scene2, date: date2, title: title2, body: body2, visibility: visibility2 = "private", photos: photos2, photoVisibility, mediaTypes } = entry;
  if (!postID(id2) || previous2 && (id2 !== previous2.id || kind2 !== previous2.kind))
    throw Error("\u624B\u8BB0\u4FE1\u606F\u4E0D\u4E00\u81F4\uFF0C\u8BF7\u4ECE\u300C\u624B\u8BB0\u7BA1\u7406\u300D\u91CD\u65B0\u6253\u5F00\u3002");
  if (/sw_[a-f0-9]{64}|(?:github_pat_|gh[pousr]_)[\w-]{6,}/i.test(title2 + "\n" + body2))
    throw Error("\u5185\u5BB9\u4E2D\u7591\u4F3C\u542B\u6709\u5BC6\u94A5\uFF0C\u8BF7\u5148\u79FB\u9664\u3002");
  if (!Array.isArray(photos2) || photos2.length > 12) throw Error("\u6BCF\u7BC7\u624B\u8BB0\u7684\u7167\u7247\u548C\u89C6\u9891\u5408\u8BA1\u6700\u591A 12 \u9879\u3002");
  if (mediaTypes !== void 0 && (!Array.isArray(mediaTypes) || mediaTypes.length !== photos2.length))
    throw Error("\u8BF7\u68C0\u67E5\u7167\u7247\u548C\u89C6\u9891\u7684\u683C\u5F0F\u3002");
  const valid = (value) => value === "public" || value === "private";
  if (!valid(visibility2) || !Array.isArray(photoVisibility) || photoVisibility.length !== photos2.length || !photoVisibility.every(valid))
    throw Error("\u8BF7\u68C0\u67E5\u624B\u8BB0\u3001\u7167\u7247\u548C\u89C6\u9891\u7684\u53EF\u89C1\u8303\u56F4\u3002");
  let count = 0, bytes = 0;
  const ids = /* @__PURE__ */ new Set();
  for (const [i, file] of photos2.entries()) {
    let type;
    if (typeof file === "string") {
      const original = Array.isArray(previous2?.photos) ? previous2.photos.indexOf(file) : -1;
      if (!uuid(file) || original < 0 || ids.has(file)) throw Error("\u8BF7\u68C0\u67E5\u624B\u8BB0\u4E2D\u7684\u539F\u6709\u7167\u7247\u548C\u89C6\u9891\u3002");
      ids.add(file);
      type = previous2.mediaTypes?.[original] ?? "image/jpeg";
    } else {
      if (!(file instanceof Blob) || !file.size) throw Error("\u8BF7\u91CD\u65B0\u9009\u62E9\u7167\u7247\u6216\u89C6\u9891\u3002");
      type = file.type;
      if (type === "image/jpeg") {
        bytes += file.size;
        if (file.size > 6 * MiB || bytes > 24 * MiB) throw Error("\u7167\u7247\u5355\u5F20\u6700\u591A 6 MiB\uFF0C\u65B0\u589E\u5408\u8BA1\u6700\u591A 24 MiB\u3002");
      } else if (videoTypes.has(type)) {
        if (file.size < 16) throw Error("\u89C6\u9891\u6587\u4EF6\u4E0D\u5B8C\u6574\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u3002");
        if (file.size > maxVideoBytes) throw Error("\u6BCF\u6BB5\u89C6\u9891\u6700\u591A 150 MiB\u3002");
      }
      count++;
    }
    if (type !== "image/jpeg" && !videoTypes.has(type) || mediaTypes && mediaTypes[i] !== type)
      throw Error("\u8BF7\u68C0\u67E5\u7167\u7247\u548C\u89C6\u9891\u7684\u683C\u5F0F\u3002");
  }
  const uploaded = [];
  let index = 0;
  for (const file of photos2) {
    if (typeof file === "string") uploaded.push(file);
    else {
      const video = videoTypes.has(file.type);
      const label = ++index + " / " + count + " \xB7 \u6B63\u5728\u4E0A\u4F20" + (video ? "\u89C6\u9891" : "\u7167\u7247");
      progress?.(label + "\u2026");
      uploaded.push(video ? await uploadVideo(file, request, progress, label) : (await request("uploads", file)).id);
    }
  }
  return { id: id2, kind: kind2, scene: scene2, date: date2, title: title2, body: body2, visibility: visibility2, photos: uploaded, photoVisibility };
}
async function save(change, progress) {
  if (!session) throw Error("\u8BF7\u5148\u9A8C\u8BC1\u7AD9\u4E3B\u8EAB\u4EFD\u3002");
  if (publishing) throw Error("\u6B63\u5728\u4FDD\u5B58\u53E6\u4E00\u9879\u4FEE\u6539\uFF0C\u8BF7\u7A0D\u5019\u3002");
  publishing = true;
  const { request } = session;
  const wasInert = account.inert;
  account.inert = true;
  try {
    let message = "\u6B63\u5728\u4FDD\u5B58\u8BBE\u7F6E\u2026";
    if ("entry" in change) {
      const { previous: previous2, entry } = change;
      if (previous2 && (!postID(previous2.id) || !uuid(previous2.revision))) throw Error("\u8FD9\u4EFD\u8349\u7A3F\u7F3A\u5C11\u624B\u8BB0\u7248\u672C\uFF0C\u8BF7\u4ECE\u300C\u624B\u8BB0\u7BA1\u7406\u300D\u91CD\u65B0\u6253\u5F00\u3002");
      change = {
        previous: previous2 ? { id: previous2.id, revision: previous2.revision } : null,
        entry: entry ? await prepare(entry, previous2, request, progress) : null
      };
      message = !entry ? "\u6B63\u5728\u5220\u9664\u624B\u8BB0\u2026" : entry.visibility === "public" ? "\u6B63\u5728\u516C\u5F00\u53D1\u5E03\u2026" : "\u6B63\u5728\u79C1\u5BC6\u4FDD\u5B58\u2026";
    }
    progress?.(message);
    return await request("save", JSON.stringify(change));
  } finally {
    publishing = false;
    account.inert = wasInert;
  }
}
async function publishEntry({ previous: previous2, entry, progress }) {
  const content = await save({ previous: previous2, entry }, progress);
  const id2 = entry?.id ?? previous2.id;
  const expected = content.entries.find((row) => row.id === id2) ?? null;
  if (Boolean(expected) !== Boolean(entry)) throw Error("\u6682\u65F6\u65E0\u6CD5\u786E\u8BA4\u4FDD\u5B58\u7ED3\u679C\uFF0C\u8BF7\u5728\u300C\u624B\u8BB0\u7BA1\u7406\u300D\u6838\u5BF9\u3002");
  const path = entry ? "post/" + encodeURIComponent(id2) : previous2.kind === "album" ? "albums" : "home/" + previous2.scene;
  return { id: id2, expected, url: site + "/?published=" + Date.now() + "#" + path };
}
function mediaSummary(entry, hiddenOnly = false) {
  let photos2 = 0, videos = 0;
  for (let i = 0; i < entry.photos.length; i++) {
    if (hiddenOnly && entry.photoVisibility[i] !== "private") continue;
    if (videoTypes.has(entry.mediaTypes?.[i])) videos++;
    else photos2++;
  }
  return [photos2 && photos2 + " \u5F20\u7167\u7247", videos && videos + " \u6BB5\u89C6\u9891"].filter(Boolean).join("\u3001");
}
function dashboard({ onEdit, onNew }) {
  if (!session) return;
  const box = dialog("\u624B\u8BB0\u7BA1\u7406");
  const notice = element("p", "\u6B63\u5728\u8BFB\u53D6\u624B\u8BB0\u2026", "pub-status");
  notice.setAttribute("role", "status");
  const tools = element("div", null, "pub-tools");
  const tabs = element("div", null, "pub-tabs");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "\u624B\u8BB0\u7C7B\u578B");
  const list = element("div", null, "pub-list");
  const prefs = element("div", null, "pub-prefs");
  let kind2 = document.querySelector('input[name="kind"]:checked')?.value === "album" ? "album" : "article";
  const create = button("", () => {
    box.close();
    onNew(kind2);
  }, "pub-create");
  tools.append(tabs, create);
  tools.hidden = true;
  box.append(notice, tools, list, prefs);
  box.showModal();
  function paint(content) {
    tools.hidden = false;
    const entries = [...content.entries].sort((a, b) => b.date.localeCompare(a.date));
    function select(type) {
      kind2 = type;
      for (const tab of tabs.children) tab.setAttribute("aria-pressed", String(tab.dataset.kind === type));
      create.textContent = "\u65B0\u5EFA" + kinds[kind2];
      list.replaceChildren();
      for (const entry of entries) {
        if (entry.kind !== kind2) continue;
        const row = button("", () => {
          box.close();
          onEdit(entry);
        }, "pub-item");
        const text = element("span");
        const visible = entry.visibility === "public";
        const hidden = visible && mediaSummary(entry, true);
        const detail = entry.photos.length ? " \xB7 " + mediaSummary(entry) + (hidden ? "\uFF0C\u9690\u85CF " + hidden : "") : "";
        text.append(element("strong", entry.title), element("small", names[entry.scene] + " \xB7 " + entry.date + detail));
        const badge = element("span", visible ? "\u516C\u5F00" : "\u79C1\u5BC6", "pub-badge" + (visible ? "" : " is-private"));
        row.append(text, badge, element("span", "\u7F16\u8F91", "pub-edit"));
        list.append(row);
      }
      if (!list.childElementCount) list.append(element("p", "\u8FD8\u6CA1\u6709" + kinds[kind2] + "\u3002"));
    }
    tabs.replaceChildren();
    for (const [type, label] of Object.entries(kinds)) {
      const total = entries.filter((entry) => entry.kind === type).length;
      const tab = button(label + " " + total, () => select(type));
      tab.dataset.kind = type;
      tabs.append(tab);
    }
    select(kind2);
    const current = content.showSamples;
    const toggle = button(current ? "\u9690\u85CF\u793A\u4F8B" : "\u663E\u793A\u793A\u4F8B", async () => {
      if (!confirm((current ? "\u5728\u535A\u5BA2\u4E0A\u9690\u85CF\u793A\u4F8B\u624B\u8BB0\uFF1F" : "\u5728\u535A\u5BA2\u4E0A\u663E\u793A\u793A\u4F8B\u624B\u8BB0\uFF1F") + " \u4F60\u7684\u624B\u8BB0\u4E0D\u53D7\u5F71\u54CD\u3002")) return;
      toggle.disabled = tools.inert = list.inert = true;
      try {
        const updated = await save({ previousShowSamples: current, showSamples: !current }, (msg) => notice.textContent = msg);
        if (!box.open) return;
        notice.textContent = updated.showSamples ? "\u793A\u4F8B\u5DF2\u516C\u5F00\u663E\u793A\u3002" : "\u793A\u4F8B\u5DF2\u9690\u85CF\u3002";
        paint(updated);
      } catch (error) {
        notice.textContent = error.message;
      } finally {
        tools.inert = list.inert = toggle.disabled = false;
      }
    });
    prefs.replaceChildren(element("span", current ? "\u535A\u5BA2\u6B63\u5728\u663E\u793A\u793A\u4F8B" : "\u535A\u5BA2\u5DF2\u9690\u85CF\u793A\u4F8B"), toggle);
  }
  session.request("owner").then((data) => {
    if (!box.open) return;
    notice.textContent = "\u70B9\u300C\u7F16\u8F91\u300D\u53EF\u5207\u6362\u4E3A\u516C\u5F00\u6216\u4EC5\u81EA\u5DF1\u53EF\u89C1\uFF0C\u4E5F\u53EF\u5355\u72EC\u9690\u85CF\u7167\u7247\u6216\u89C6\u9891\u3002";
    paint(data);
  }).catch((err) => {
    notice.textContent = err.message;
  });
}
async function initPublishing(handlers) {
  if (window.self !== window.top) throw Error("\u8BF7\u5728\u72EC\u7ACB\u7A97\u53E3\u6253\u5F00\u5199\u4F5C\u53F0\u3002");
  onLock = handlers.onLock;
  const manage = button("\u624B\u8BB0\u7BA1\u7406", () => dashboard(handlers));
  const identity = button(local ? "\u672C\u673A\u5DF2\u8FDE\u63A5" : "\u5DF2\u8FDE\u63A5", accountInfo, "pub-account is-online");
  identity.title = "YunfeiLi7 \xB7 \u7AD9\u4E3B";
  account.replaceChildren(manage, identity);
  const params2 = new URLSearchParams(location.search), scene2 = params2.get("scene");
  const back = params2.get("kind") === "album" ? "albums" : Object.hasOwn(names, scene2) ? "home/" + scene2 : "home";
  const home = document.querySelector("#home"), backLink = document.querySelector("#gate-return");
  home.href = backLink.href = (online ? "./" : site + "/") + "#" + back;
  if (!local && !online) {
    gateForm.hidden = true;
    gateMessage.textContent = "\u5F53\u524D\u9875\u9762\u4E0D\u80FD\u767B\u5F55\uFF0C\u8BF7\u4ECE\u535A\u5BA2\u7684\u5199\u4F5C\u5165\u53E3\u8FDB\u5165\u3002";
    backLink.textContent = "\u524D\u5F80\u5199\u4F5C\u53F0";
    backLink.href = site + "/write.html";
    throw Error("\u8BF7\u6253\u5F00\u6B63\u5F0F\u5199\u4F5C\u53F0\u3002");
  }
  gateKey.disabled = gateKey.hidden = document.querySelector('[for="gate-key"]').hidden = local;
  gateConnect.textContent = local ? "\u91CD\u65B0\u8FDE\u63A5" : "\u8FDB\u5165\u5199\u4F5C\u53F0";
  gateConnect.disabled = false;
  if (!local) gateMessage.textContent = "\u5728\u81EA\u5DF1\u7684\u7535\u8111\u4E0A\u53CC\u51FB\u300C\u5199\u624B\u8BB0.cmd\u300D\u53EF\u76F4\u63A5\u8FDB\u5165\u3002\u4E5F\u53EF\u8FD0\u884C\u300C\u590D\u5236\u5199\u4F5C\u5BC6\u94A5.cmd\u300D\uFF0C\u5728\u4E0B\u65B9\u7C98\u8D34\u5BC6\u94A5\u3002";
  return new Promise((resolve) => {
    let started = false;
    async function unlock() {
      if (session || opening || gateConnect.disabled) return;
      const key = local ? "" : gateKey.value.trim();
      gateKey.value = "";
      if (!local && (!online || !writeKey.test(key))) {
        gateMessage.textContent = "\u8BF7\u7C98\u8D34\u300C\u590D\u5236\u5199\u4F5C\u5BC6\u94A5.cmd\u300D\u63D0\u4F9B\u7684\u5B8C\u6574\u5199\u4F5C\u5BC6\u94A5\u3002";
        gateKey.focus();
        return;
      }
      gateConnect.disabled = gateKey.disabled = true;
      const attempt = opening = connect(key);
      gateMessage.textContent = local ? "\u6B63\u5728\u8FDE\u63A5\u672C\u673A\u5199\u4F5C\u53F0\u2026" : "\u6B63\u5728\u9A8C\u8BC1\u5199\u4F5C\u5BC6\u94A5\u2026";
      try {
        const data = await attempt.request("owner");
        if (opening !== attempt) return;
        session = attempt;
        opening = null;
        gate.hidden = true;
        main.hidden = account.hidden = heading.hidden = false;
        if (started) handlers.onUnlock?.(data);
        else {
          started = true;
          resolve(data);
        }
      } catch (error) {
        if (opening !== attempt && session !== attempt) return;
        lockDesk(error.message);
        if (!local) gateKey.focus();
      }
    }
    gateForm.onsubmit = (event) => {
      event.preventDefault();
      unlock();
    };
    window.addEventListener("pagehide", () => lockDesk("\u8BF7\u91CD\u65B0\u9A8C\u8BC1\u7AD9\u4E3B\u8EAB\u4EFD\u3002"));
    window.addEventListener("pageshow", (event) => {
      if (event.persisted && local) unlock();
    });
    if (local) unlock();
  });
}

// write.js
var $ = (selector) => document.querySelector(selector);
var desk = $("#desk");
var title = $("#title");
var body = $("#body");
var date = $("#date");
var grid = $("#grid");
var state = $("#save-state");
var drawer = $("#drawer");
var files = $("#files");
var scene = desk.elements.namedItem("scene");
var kind = desk.elements.namedItem("kind");
var visibility = desk.elements.namedItem("visibility");
var isPublic = () => visibility.value === "public";
var locations = { mountain: "\u5C71 \xB7 \u63A2\u7D22", sea: "\u6D77 \xB7 \u81EA\u7531", moon: "\u6708 \xB7 \u72EC\u5904" };
var params = new URLSearchParams(location.search);
var initialScene = Object.hasOwn(locations, params.get("scene")) ? params.get("scene") : "mountain";
var initialKind = params.get("kind") === "album" ? "album" : "article";
var kindNames = { article: "\u6587\u7AE0", album: "\u76F8\u518C" };
var openDrafts = /* @__PURE__ */ new Map();
var activeKind = initialKind;
var locked = () => $("#writer-main").hidden;
var local2 = location.hostname === "127.0.0.1" || location.hostname === "localhost";
var maxItems = 12;
var MiB2 = 1024 * 1024;
var videoTypes2 = { mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm" };
var isVideo = (item) => item.type.startsWith("video/");
var mediaName = (item) => isVideo(item) ? "\u89C6\u9891" : "\u7167\u7247";
var marker = /^\[\[(照片|视频)(\d+)\]\]$/;
var markerFor = (i) => "[[" + mediaName(photos[i]) + (i + 1) + "]]";
var markerError = "\u8BF7\u68C0\u67E5\u6B63\u6587\u4E2D\u7684\u7167\u7247\u548C\u89C6\u9891\u7C7B\u578B\u53CA\u7F16\u53F7\uFF0C\u6BCF\u9879\u53EA\u80FD\u63D2\u5165\u4E00\u6B21\u3002";
var albumError = "\u516C\u5F00\u76F8\u518C\u81F3\u5C11\u9700\u8981\u4E00\u5F20\u516C\u5F00\u7167\u7247\u6216\u4E00\u6BB5\u516C\u5F00\u89C6\u9891\u3002";
var hint = $("#photo-hint").textContent;
var credential = /sw_[a-f0-9]{64}|(?:github_pat_|gh[pousr]_)[\w-]{6,}/i;
var photoID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
var validPhoto = (value) => value instanceof Blob || typeof value === "string" && photoID.test(value);
var previous = null;
var id;
var photos = [];
var busy = true;
var revision = 0;
var saved = 0;
var saveTimer;
var generation = 0;
var interrupted = null;
var stale = (turn) => generation !== turn || locked();
function element2(tag, text) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  return el;
}
function button2(label, action, icon) {
  const el = element2("button", icon ? null : label);
  el.type = "button";
  el.title = label;
  el.setAttribute("aria-label", label);
  if (icon) el.innerHTML = '<svg aria-hidden="true"><use href="#' + icon + '"/></svg>';
  el.onclick = action;
  return el;
}
function notify(message = "") {
  $("#notice span").textContent = message;
  $("#notice").hidden = !message;
}
$("#notice button").onclick = () => notify();
for (const b of document.querySelectorAll("[data-close]")) b.onclick = () => b.closest("dialog").close();
function confirmAction(heading2, detail, yes) {
  const dialog2 = $("#question");
  $("#question-title").textContent = heading2;
  $("#question-detail").textContent = detail;
  $("#question .primary").textContent = yes;
  dialog2.returnValue = "";
  dialog2.querySelector("form").onsubmit = (event) => {
    event.preventDefault();
    dialog2.close(event.submitter?.value || "cancel");
  };
  return new Promise((resolve) => {
    dialog2.onclose = () => resolve(dialog2.returnValue === "yes");
    dialog2.showModal();
  });
}
function lock(value) {
  busy = desk.inert = $("#account").inert = value;
  desk.setAttribute("aria-busy", String(value));
  $("#notice button").hidden = value;
}
function today() {
  const now = /* @__PURE__ */ new Date();
  return new Date(+now - now.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
}
function syncRoute(hasDraft = false) {
  const url = new URL(location.href);
  url.searchParams.set("scene", scene.value);
  url.searchParams.set("kind", activeKind);
  if (previous) url.searchParams.set("edit", id);
  else url.searchParams.delete("edit");
  if (hasDraft) url.searchParams.set("draft", id);
  else url.searchParams.delete("draft");
  history.replaceState(null, "", url);
  $("#home").href = (local2 ? "https://yunfeili7.github.io/" : "./") + (activeKind === "album" ? "#albums" : "#home/" + scene.value);
}
function snapshot() {
  return {
    id,
    scene: scene.value,
    kind: activeKind,
    date: date.value,
    title: title.value,
    body: body.value,
    visibility: visibility.value,
    photos: photos.map((photo) => photo.value),
    mediaTypes: photos.map((photo) => photo.type),
    photoVisibility: photos.map((photo) => photo.visibility)
  };
}
function hasCredential() {
  return credential.test(title.value) || credential.test(body.value);
}
var db;
async function drafts(operation, write = false) {
  db ??= await new Promise((resolve, reject) => {
    const open = indexedDB.open("shanwai-writer", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("drafts", { keyPath: "id" });
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  return new Promise((resolve, reject) => {
    const tx = db.transaction("drafts", write ? "readwrite" : "readonly");
    const request = operation(tx.objectStore("drafts"));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}
async function countDrafts() {
  const turn = generation;
  const count = await drafts((s) => s.count()).catch(() => 0);
  if (!stale(turn)) $("#draft-count").textContent = count || "";
}
function changed() {
  revision++;
  clearTimeout(saveTimer);
  if (!previous && !title.value && !body.value && !photos.length && !new URL(location.href).searchParams.has("draft")) {
    saved = revision;
    state.textContent = "\u8349\u7A3F\u81EA\u52A8\u4FDD\u5B58\u5728\u672C\u673A";
    return;
  }
  if (hasCredential()) {
    state.textContent = "\u7591\u4F3C\u5BC6\u94A5\uFF0C\u8BF7\u79FB\u9664\u540E\u518D\u4FDD\u5B58";
    return;
  }
  state.textContent = "\u5C1A\u672A\u4FDD\u5B58";
  saveTimer = setTimeout(saveDraft, 600);
}
async function saveDraft() {
  clearTimeout(saveTimer);
  if (locked() || hasCredential()) return false;
  if (saved === revision) return true;
  if (photos.some((photo) => !validPhoto(photo.value))) {
    state.textContent = "\u8BF7\u79FB\u9664\u65E0\u6CD5\u8BFB\u53D6\u7684\u7167\u7247\u6216\u89C6\u9891\u518D\u4FDD\u5B58";
    return false;
  }
  const turn = revision;
  const row = { id, previous, entry: snapshot(), updated: Date.now() };
  try {
    await drafts((s) => s.put(row), true);
    if (turn === revision) {
      saved = turn;
      syncRoute(true);
      state.textContent = "\u5DF2\u5B58\u5165\u672C\u673A\u8349\u7A3F \xB7 " + (/* @__PURE__ */ new Date()).toTimeString().slice(0, 5);
    }
    countDrafts();
    return true;
  } catch {
    if (turn === revision) state.textContent = "\u672A\u80FD\u4FDD\u5B58\u8349\u7A3F\uFF0C\u8BF7\u68C0\u67E5\u6D4F\u89C8\u5668\u5B58\u50A8\u7A7A\u95F4";
    return false;
  }
}
function saveNow() {
  if (busy) return;
  if (!title.value && !body.value && !photos.length) return notify("\u5148\u5199\u4E00\u70B9\u6587\u5B57\uFF0C\u6216\u6DFB\u52A0\u7167\u7247\u3001\u89C6\u9891\u3002");
  if (hasCredential()) return notify("\u8BF7\u79FB\u9664\u7591\u4F3C\u5BC6\u94A5\u540E\u518D\u4FDD\u5B58\u3002");
  notify();
  changed();
  saveDraft();
}
$("#save").onclick = saveNow;
document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s" && !locked() && !$("dialog[open]")) {
    event.preventDefault();
    saveNow();
  }
});
window.addEventListener("beforeunload", (event) => {
  if (busy && id || revision !== saved || interrupted) {
    event.preventDefault();
    event.returnValue = true;
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && revision !== saved) saveDraft();
});
function countText() {
  const length = body.value.replace(/^[ \t]*\[\[(?:照片|视频)\d+\]\][ \t]*$/gm, "").replace(/\s/g, "").length;
  $("#length").textContent = length.toLocaleString("zh-CN") + " \u5B57";
}
function setKind() {
  const album = kind.value === "album";
  title.placeholder = album ? "\u76F8\u518C\u540D\u79F0" : "\u6587\u7AE0\u6807\u9898";
  body.placeholder = album ? "\u4E3A\u76F8\u518C\u5199\u51E0\u53E5\u8BDD\uFF08\u9009\u586B\uFF09" : "\u4ECA\u5929\u60F3\u8BB0\u4E0B\u4EC0\u4E48\uFF1F";
  body.required = !album;
}
function load(entry = null, draft = null, nextScene = scene.value, nextKind = activeKind) {
  clearTimeout(saveTimer);
  saved = ++revision;
  notify();
  previous = draft ? draft.previous?.revision ? draft.previous : null : entry;
  const item = draft?.entry || entry;
  id = item?.id || "post-" + crypto.randomUUID();
  activeKind = item?.kind || nextKind;
  kind.value = activeKind;
  visibility.value = item?.visibility === "public" ? "public" : "private";
  openDrafts.set(activeKind, { id, previous });
  scene.value = item?.scene || nextScene;
  date.value = item?.date || today();
  title.value = item?.title || "";
  body.value = item?.body || "";
  body.setSelectionRange(body.value.length, body.value.length);
  photos.forEach(release);
  photos = (item?.photos || []).map((value, i) => asPhoto(value, item.photoVisibility?.[i], item.mediaTypes?.[i]));
  $("#remove").hidden = !previous;
  $("#heading").textContent = (previous ? "\u7F16\u8F91" : "\u65B0\u5EFA") + kindNames[activeKind];
  $("#remove").textContent = "\u5220\u9664" + kindNames[activeKind];
  $("#blank").lastChild.textContent = "\u65B0\u5EFA" + kindNames[activeKind];
  state.textContent = draft ? "\u5DF2\u6062\u590D\u672C\u673A\u8349\u7A3F" : "\u8349\u7A3F\u81EA\u52A8\u4FDD\u5B58\u5728\u672C\u673A";
  setKind();
  countText();
  paintPhotos();
  if (photos.some((photo) => !validPhoto(photo.value))) notify("\u65E7\u8349\u7A3F\u4E2D\u6709\u65E0\u6CD5\u8BFB\u53D6\u7684\u7167\u7247\u6216\u89C6\u9891\uFF0C\u8BF7\u79FB\u9664\u540E\u91CD\u65B0\u6DFB\u52A0\u3002");
  syncRoute(!!draft);
  countDrafts();
  window.scrollTo(0, 0);
}
async function switchTo(entry, draft, nextKind = activeKind, resume = false) {
  if (busy || locked()) return;
  const turn = generation;
  lock(true);
  try {
    const stored = await saveDraft();
    if (stale(turn) || !stored && !await confirmAction("\u653E\u5F03\u672A\u4FDD\u5B58\u7684\u4FEE\u6539\uFF1F", "\u5F53\u524D\u4FEE\u6539\u6CA1\u6709\u5B58\u5165\u8349\u7A3F\uFF0C\u5207\u6362\u540E\u5C06\u4E22\u5931\u3002", "\u653E\u5F03\u4FEE\u6539")) return;
    const tab = resume && openDrafts.get(nextKind);
    if (tab) entry = tab.previous;
    const lookup = tab?.id || entry?.id;
    if (lookup && !draft) draft = await drafts((s) => s.get(lookup)).catch(() => null);
    if (stale(turn)) return;
    const outdated = entry && draft && draft.previous?.revision !== entry.revision;
    load(entry, outdated ? null : draft, scene.value, nextKind);
    if (outdated) notify("\u5DF2\u6253\u5F00\u6700\u65B0\u7248\u3002\u65E7\u8349\u7A3F\u4ECD\u5728\u300C\u672C\u673A\u8349\u7A3F\u300D\u4E2D\uFF0C\u7EE7\u7EED\u4FEE\u6539\u4F1A\u8986\u76D6\u5B83\u3002");
  } finally {
    if (!stale(turn)) lock(false);
  }
}
async function listDrafts() {
  const turn = generation;
  const list = $("#draft-list");
  const rows = await drafts((s) => s.getAll());
  if (stale(turn)) return;
  list.replaceChildren();
  if (!rows.length) list.append(element2("p", "\u8FD8\u6CA1\u6709\u8349\u7A3F\u3002"));
  rows.sort((a, b) => b.updated - a.updated);
  for (const type of [activeKind, activeKind === "album" ? "article" : "album"]) {
    const group = rows.filter((row) => row.entry.kind === type);
    if (!group.length) continue;
    list.append(element2("h3", kindNames[type] + " \xB7 " + group.length));
    for (const row of group) list.append(draftRow(row));
  }
}
function draftRow(row) {
  const record = element2("div");
  const take = button2(row.entry.title || "\u672A\u547D\u540D\u624B\u8BB0", () => {
    drawer.close();
    switchTo(null, row);
  });
  take.append(element2("small", locations[row.entry.scene] + " \xB7 " + (row.entry.visibility === "public" ? "\u62DF\u516C\u5F00" : "\u4EC5\u81EA\u5DF1") + " \xB7 " + new Date(row.updated).toLocaleString("zh-CN")));
  const discard = button2("\u5220\u9664", async () => {
    const turn = generation;
    if (!await confirmAction("\u5220\u9664\u8FD9\u4EFD\u8349\u7A3F\uFF1F", "\u4EC5\u5220\u9664\u6B64\u6D4F\u89C8\u5668\u4E2D\u7684\u8349\u7A3F\uFF0C\u5DF2\u53D1\u5E03\u7684\u624B\u8BB0\u4E0D\u53D7\u5F71\u54CD\u3002", "\u5220\u9664\u8349\u7A3F")) return;
    try {
      await drafts((s) => s.delete(row.id), true);
      if (stale(turn)) return;
      if (openDrafts.get(row.entry.kind)?.id === row.id) openDrafts.delete(row.entry.kind);
      if (row.id === id) load(previous);
      countDrafts();
      await listDrafts();
    } catch {
      drawer.close();
      notify("\u5220\u9664\u8349\u7A3F\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002");
    }
  });
  record.append(take, discard);
  return record;
}
$("#drafts").onclick = async () => {
  const turn = generation;
  lock(true);
  try {
    if (!await saveDraft()) return notify("\u5F53\u524D\u8349\u7A3F\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u5185\u5BB9\u548C\u6D4F\u89C8\u5668\u5B58\u50A8\u3002");
    await listDrafts();
    if (!stale(turn)) drawer.showModal();
  } catch {
    notify("\u65E0\u6CD5\u8BFB\u53D6\u8349\u7A3F\uFF0C\u8BF7\u68C0\u67E5\u6D4F\u89C8\u5668\u7684\u5B58\u50A8\u6743\u9650\u3002");
  } finally {
    if (!stale(turn)) lock(false);
  }
};
drawer.onclose = () => $("#draft-list").replaceChildren();
$("#blank").onclick = () => {
  drawer.close();
  switchTo(null);
};
function asPhoto(value, scope = "public", savedType) {
  const type = value instanceof Blob ? value.type : savedType || "image/jpeg";
  const url = value instanceof Blob ? URL.createObjectURL(value) : null;
  return { value, url, type, visibility: scope === "public" ? "public" : "private" };
}
function release(photo) {
  if (photo.url) URL.revokeObjectURL(photo.url);
}
function arrange(from, to) {
  const before = [...photos];
  const [item] = photos.splice(from, 1);
  if (to == null) release(item);
  else photos.splice(to, 0, item);
  body.value = body.value.split("\n").map((line) => {
    const ref = line.trim().match(marker);
    const source = ref && before[Number(ref[2]) - 1];
    if (!source || mediaName(source) !== ref[1]) return line;
    const index = photos.indexOf(source);
    return index < 0 ? "" : markerFor(index);
  }).join("\n");
  paintPhotos();
  changed();
  (grid.children[to ?? Math.min(from, photos.length - 1)]?.firstElementChild || $("#drop")).focus();
}
function place(i) {
  const tag = markerFor(i);
  const lines = body.value.split("\n");
  if (lines.some((line) => line.trim() === tag)) {
    body.value = lines.filter((line) => line.trim() !== tag).join("\n");
  } else {
    const pos = body.selectionEnd;
    const prefix = pos && body.value[pos - 1] !== "\n" ? "\n" : "";
    const insertion = prefix + tag + "\n";
    if (body.value.length + insertion.length > body.maxLength) return notify("\u8BF7\u7F29\u77ED\u6B63\u6587\u518D\u63D2\u5165" + mediaName(photos[i]) + "\u3002");
    body.setRangeText(insertion, pos, pos, "end");
  }
  paintPhotos();
  changed();
  body.focus();
}
async function loadPhoto(photo) {
  try {
    const blob = await readOwnerPhoto(photo.value);
    if (blob.type !== photo.type) throw Error();
    if (photos.includes(photo)) photo.url = URL.createObjectURL(blob);
  } catch {
    photo.failed = true;
    if (!isVideo(photo) && photos.includes(photo)) $("#retry-photos").hidden = false;
  } finally {
    photo.pending = null;
  }
}
function photoImage(i, number = i + 1) {
  const photo = photos[i];
  const image = element2("img");
  image.alt = "\u7167\u7247 " + number;
  if (photo.url) {
    image.src = photo.url;
    return image;
  }
  const placeholder = element2("span", "\u6B63\u5728\u8BFB\u53D6\u2026");
  placeholder.className = "photo-loading";
  if (!photoID.test(photo.value)) {
    placeholder.textContent = "\u8BF7\u79FB\u9664\u5E76\u91CD\u65B0\u6DFB\u52A0";
  } else if (photo.failed) {
    placeholder.textContent = "\u7167\u7247\u8BFB\u53D6\u5931\u8D25";
  } else {
    photo.pending ??= loadPhoto(photo);
    photo.pending.then(() => {
      if (!placeholder.isConnected) return;
      if (!photo.url) {
        placeholder.textContent = "\u7167\u7247\u8BFB\u53D6\u5931\u8D25";
        return;
      }
      image.src = photo.url;
      placeholder.replaceWith(image);
    });
  }
  return placeholder;
}
function videoFrame(video) {
  const frame = element2("canvas");
  const scale = Math.min(1, 540 / Math.max(video.videoWidth, video.videoHeight));
  frame.width = Math.max(1, Math.round(video.videoWidth * scale));
  frame.height = Math.max(1, Math.round(video.videoHeight * scale));
  const ctx = frame.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, frame.width, frame.height);
  return frame;
}
function videoCover(photo) {
  const cover = element2("span");
  cover.className = "video-cover";
  cover.innerHTML = '<svg aria-hidden="true"><use href="#play"/></svg>';
  if (photo.frame) cover.prepend(photo.frame);
  return cover;
}
function videoPreview(photo, number) {
  if (!photo.url) {
    const load2 = button2("\u52A0\u8F7D\u89C6\u9891 " + number, async () => {
      load2.disabled = true;
      load2.textContent = "\u6B63\u5728\u52A0\u8F7D\u89C6\u9891\u2026";
      load2.setAttribute("aria-label", load2.textContent);
      photo.pending ??= loadPhoto(photo);
      await photo.pending;
      if (!load2.isConnected || !photos.includes(photo)) return;
      if (photo.url) load2.replaceWith(videoPreview(photo, number));
      else {
        load2.disabled = false;
        load2.textContent = "\u8BFB\u53D6\u5931\u8D25\uFF0C\u91CD\u8BD5\u52A0\u8F7D\u89C6\u9891 " + number;
        load2.setAttribute("aria-label", load2.textContent);
      }
    }, "play");
    load2.className = "load-video";
    load2.append("\u52A0\u8F7D\u89C6\u9891 " + number);
    return load2;
  }
  const player = element2("video");
  player.setAttribute("aria-label", "\u89C6\u9891 " + number);
  player.controls = player.playsInline = true;
  player.preload = "metadata";
  player.onloadeddata = () => {
    const index = photos.indexOf(photo);
    if (index < 0 || photo.frame || !player.isConnected) return;
    photo.frame = videoFrame(player);
    if (photo.frame) grid.children[index].querySelector(".video-cover").prepend(photo.frame);
  };
  player.onerror = () => player.replaceWith(element2("p", "\u6B64\u6D4F\u89C8\u5668\u65E0\u6CD5\u64AD\u653E\u89C6\u9891 " + number + "\uFF0C\u5EFA\u8BAE\u8F6C\u4E3A MP4\uFF08H.264\uFF09\u540E\u91CD\u65B0\u6DFB\u52A0\u3002"));
  player.src = photo.url;
  return player;
}
$("#retry-photos").onclick = () => {
  for (const photo of photos) photo.failed = false;
  paintPhotos();
};
function photoScope(photo, number) {
  const label = element2("label");
  label.className = "scope";
  label.innerHTML = '<svg aria-hidden="true"><use href="#lock"/></svg><svg aria-hidden="true"><use href="#down"/></svg>';
  const select = element2("select");
  select.setAttribute("aria-label", mediaName(photo) + " " + number + " \u7684\u53EF\u89C1\u8303\u56F4");
  select.add(new Option("\u8DDF\u968F" + kindNames[activeKind], "public"));
  select.add(new Option("\u4EC5\u81EA\u5DF1", "private"));
  select.value = photo.visibility;
  select.onchange = () => {
    photo.visibility = select.value;
    updateAudience();
    changed();
  };
  label.insertBefore(select, label.lastChild);
  return label;
}
var follows = (photo) => photo.visibility === "public";
function mediaCount(items) {
  const videos = items.filter(isVideo).length, pictures = items.length - videos;
  return [pictures && pictures + " \u5F20\u7167\u7247", videos && videos + " \u6BB5\u89C6\u9891"].filter(Boolean).join("\u3001");
}
function photoSummary() {
  if (!photos.length) return "";
  const visible = photos.filter(follows), hidden = photos.filter((item) => !follows(item));
  if (!isPublic()) return mediaCount(photos) + "\u4EC5\u81EA\u5DF1\u53EF\u89C1\u3002" + (visible.length ? "\u6539\u4E3A\u516C\u5F00\u65F6\uFF0C" + mediaCount(visible) + "\u5C06\u968F" + kindNames[activeKind] + "\u516C\u5F00\u3002" : "");
  if (!visible.length) return activeKind === "album" ? albumError : "\u6240\u6709\u5F71\u50CF\u4EC5\u81EA\u5DF1\u53EF\u89C1\uFF0C\u8BBF\u5BA2\u53EA\u80FD\u770B\u5230\u6587\u5B57\u3002";
  const cover = mediaName(visible[0]) + " " + (photos.indexOf(visible[0]) + 1);
  return "\u516C\u5F00 " + mediaCount(visible) + (hidden.length ? "\uFF0C\u4EC5\u81EA\u5DF1\u53EF\u89C1 " + mediaCount(hidden) : "") + "\u3002" + cover + " \u4E3A\u516C\u5F00\u5C01\u9762\u3002";
}
function updateAudience() {
  $("#submit span").textContent = isPublic() ? previous ? "\u516C\u5F00\u66F4\u65B0" : "\u516C\u5F00\u53D1\u5E03" : previous ? "\u79C1\u5BC6\u66F4\u65B0" : "\u79C1\u5BC6\u4FDD\u5B58";
  $("#photo-audience").hidden = !photos.length;
  $("#photo-audience").textContent = photoSummary();
  const first = isPublic() ? photos.findIndex(follows) : 0;
  photos.forEach((photo, i) => {
    const tile = grid.children[i], cover = tile.querySelector(".cover");
    const visible = isPublic() && follows(photo);
    const number = i + 1;
    tile.querySelector(".number").textContent = number + (i === first ? " \xB7 \u5C01\u9762" : "");
    cover.setAttribute("aria-pressed", String(i === first));
    cover.title = i === first ? "\u5C01\u9762" + mediaName(photo) : isPublic() && !visible ? "\u4EC5\u81EA\u5DF1\u53EF\u89C1\uFF0C\u4E0D\u80FD\u7528\u4F5C\u516C\u5F00\u5C01\u9762" : "\u5C06" + mediaName(photo) + " " + number + " \u8BBE\u4E3A\u5C01\u9762";
    cover.setAttribute("aria-label", cover.title);
    tile.querySelector(".scope use").setAttribute("href", visible ? "#globe" : "#lock");
    tile.querySelector("option").textContent = isPublic() ? "\u968F" + kindNames[activeKind] + "\u516C\u5F00" : "\u8DDF\u968F" + kindNames[activeKind];
  });
}
function paintPhotos() {
  grid.replaceChildren();
  $("#retry-photos").hidden = !photos.some((photo) => !isVideo(photo) && photo.failed);
  $("#drop").hidden = photos.length > 0;
  $("#pick-more").hidden = !photos.length || photos.length === maxItems;
  $("#photo-count").textContent = photos.length + " / " + maxItems;
  $("#photo-hint").textContent = photos.length ? "\u70B9\u7F29\u7565\u56FE\u8BBE\u4E3A\u5C01\u9762\u3002\u5C06\u5149\u6807\u653E\u5728\u6B63\u6587\u4E2D\uFF0C\u70B9\u300C\u63D2\u5165\u300D\u6DFB\u52A0\u7167\u7247\u6216\u89C6\u9891\u3002\u89C6\u9891\u53EF\u5728\u300C\u9884\u89C8\u300D\u4E2D\u64AD\u653E\u3002" : hint;
  const tags = new Set(body.value.split("\n").map((line) => line.trim()));
  photos.forEach((photo, i) => {
    const tile = element2("div");
    tile.className = "photo";
    const number = i + 1;
    const label = mediaName(photo) + " " + number;
    const cover = button2("\u8BBE\u4E3A\u5C01\u9762", () => {
      if (isPublic() && !follows(photo)) return notify("\u4EC5\u81EA\u5DF1\u53EF\u89C1\u7684" + mediaName(photo) + "\u4E0D\u80FD\u7528\u4F5C\u516C\u5F00\u5C01\u9762\u3002\u8BF7\u5148\u8C03\u6574\u53EF\u89C1\u8303\u56F4\u3002");
      if (i) arrange(i, 0);
    });
    cover.className = "cover";
    const badge = element2("span");
    badge.className = "number";
    cover.replaceChildren(isVideo(photo) ? videoCover(photo) : photoImage(i), badge);
    const omit = button2("\u79FB\u9664" + label, () => arrange(i, null), "cross");
    omit.className = "omit";
    const controls = element2("div");
    controls.className = "arrange";
    const prev = button2("\u524D\u79FB" + label, () => arrange(i, i - 1), "left");
    const next = button2("\u540E\u79FB" + label, () => arrange(i, i + 1), "right");
    prev.disabled = !i;
    next.disabled = number === photos.length;
    const inline = button2(tags.has(markerFor(i)) ? "\u79FB\u51FA\u6B63\u6587" : "\u63D2\u5165", () => place(i));
    controls.append(prev, inline, next);
    tile.append(cover, omit, controls, photoScope(photo, number));
    grid.append(tile);
  });
  updateAudience();
}
desk.oninput = (event) => {
  if (event.target === files || event.target.tagName === "SELECT") return;
  if (event.target.name === "kind") {
    const next = kind.value;
    kind.value = activeKind;
    if (activeKind !== next) switchTo(null, null, next, true);
    return;
  }
  if (event.target === body) countText();
  if (event.target.name === "visibility") updateAudience();
  if (event.target.name === "scene") syncRoute(new URL(location.href).searchParams.has("draft"));
  changed();
};
body.onchange = () => {
  const tags = new Set(body.value.split("\n").map((line) => line.trim()));
  grid.querySelectorAll(".arrange button:nth-child(2)").forEach((b, i) => {
    b.title = b.textContent = tags.has(markerFor(i)) ? "\u79FB\u51FA\u6B63\u6587" : "\u63D2\u5165";
    b.setAttribute("aria-label", b.title);
  });
};
async function photoCopy(file) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const signature = String.fromCharCode(...bytes);
  if (file.type === "image/svg+xml" || /\.svgz?$/i.test(file.name) || !(signature.startsWith("\xFF\xD8\xFF") || signature.startsWith("\x89PNG\r\n\n") || signature.startsWith("RIFF") && signature.endsWith("WEBP") || signature.slice(4, 8) === "ftyp")) {
    throw Error("\u8BF7\u9009\u62E9 JPG\u3001PNG\u3001WebP \u6216\u6D4F\u89C8\u5668\u53EF\u8BFB\u53D6\u7684 HEIC\u3001AVIF \u7167\u7247\u3002");
  }
  const src = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = src;
    await image.decode();
    const scale = Math.min(1, 2400 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = element2("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    if (blob?.type !== "image/jpeg") throw Error();
    return blob;
  } catch {
    throw Error("\u7167\u7247\u65E0\u6CD5\u8BFB\u53D6\uFF0C\u8BF7\u8F6C\u6362\u4E3A JPG \u6216 PNG \u540E\u91CD\u8BD5\u3002");
  } finally {
    URL.revokeObjectURL(src);
  }
}
function detachVideo(player) {
  player.onloadeddata = player.onerror = null;
  player.pause();
  player.removeAttribute("src");
  player.load();
}
async function prepareVideo(file, type) {
  if (file.size > 150 * MiB2) throw Error("\u5DF2\u8DF3\u8FC7\u8FC7\u5927\u7684\u89C6\u9891\uFF0C\u6BCF\u6BB5\u6700\u591A 150 MiB\u3002");
  const header = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  const text = String.fromCharCode(...header);
  const webm = text.startsWith("E\xDF\xA3") && text.includes("webm");
  const boxSize = header.length >= 4 ? new DataView(header.buffer).getUint32(0) : 0;
  const mp4 = boxSize >= 16 && boxSize <= file.size && text.slice(4, 8) === "ftyp" && !/^(?:hei[cfsm]|hev[cs]|mif1|msf1|avis|avif|M4A )$/i.test(text.slice(8, 12));
  if (!type || file.size < 16 || !(type === "video/webm" ? webm : mp4)) throw Error("\u8BF7\u9009\u62E9 MP4\u3001MOV \u6216 WebM \u89C6\u9891\u3002");
  if (mp4 && text.slice(8, 12) === "qt  ") type = "video/quicktime";
  const blob = file.slice(0, file.size, type);
  const src = URL.createObjectURL(blob);
  const video = element2("video");
  let timeout;
  try {
    video.muted = video.playsInline = true;
    video.preload = "auto";
    await new Promise((resolve, reject) => {
      timeout = setTimeout(reject, 2e4);
      video.onerror = reject;
      video.onloadeddata = resolve;
      video.src = src;
    });
    if (!video.videoWidth || !video.videoHeight) throw Error();
    return { blob, frame: videoFrame(video) };
  } catch {
    throw Error("\u6B64\u6D4F\u89C8\u5668\u65E0\u6CD5\u64AD\u653E\u8BE5\u89C6\u9891\uFF0C\u8BF7\u8F6C\u4E3A MP4\uFF08H.264\uFF09\u540E\u91CD\u8BD5\u3002");
  } finally {
    clearTimeout(timeout);
    detachVideo(video);
    URL.revokeObjectURL(src);
  }
}
async function attach(batch) {
  if (busy || locked() || !batch.length) return;
  const turn = generation;
  if (photos.length + batch.length > maxItems) return notify("\u7167\u7247\u548C\u89C6\u9891\u5408\u8BA1\u6700\u591A 12 \u9879\uFF0C\u8FD8\u53EF\u6DFB\u52A0 " + (maxItems - photos.length) + " \u9879\u3002");
  lock(true);
  const errors = /* @__PURE__ */ new Set();
  let total = photos.reduce((sum, p) => sum + (!isVideo(p) && p.value instanceof Blob ? p.value.size : 0), 0);
  try {
    for (const [i, file] of batch.entries()) {
      const ext = file.name?.match(/\.(mp4|mov|webm)$/i)?.[1].toLowerCase();
      const type = ext ? videoTypes2[ext] : file.type.split(";")[0].trim();
      const video = type.startsWith("video/");
      notify("\u6B63\u5728\u5904\u7406" + (video ? "\u89C6\u9891" : "\u7167\u7247") + " " + (i + 1) + " / " + batch.length + " \u2026");
      try {
        if (video) {
          if (!Object.values(videoTypes2).includes(type)) throw Error("\u8BF7\u9009\u62E9 MP4\u3001MOV \u6216 WebM \u89C6\u9891\u3002");
          const { blob, frame } = await prepareVideo(file, type);
          if (stale(turn)) return;
          photos.push({ ...asPhoto(blob), frame });
        } else {
          const blob = await photoCopy(file);
          if (stale(turn)) return;
          if (blob.size > 6 * MiB2 || total + blob.size > 24 * MiB2) {
            errors.add("\u5DF2\u8DF3\u8FC7\u8FC7\u5927\u7684\u7167\u7247\uFF0C\u8F6C\u6362\u540E\u5355\u5F20\u6700\u591A 6 MiB\uFF0C\u65B0\u589E\u5408\u8BA1\u6700\u591A 24 MiB\u3002");
            continue;
          }
          total += blob.size;
          photos.push(asPhoto(blob));
        }
        changed();
      } catch (error) {
        if (stale(turn)) return;
        errors.add(error.message);
      }
    }
    paintPhotos();
    notify([...errors].join(" "));
  } finally {
    if (!stale(turn)) lock(false);
  }
}
$("#drop").onclick = $("#pick-more").onclick = () => files.click();
files.onchange = () => {
  const batch = Array.from(files.files);
  files.value = "";
  attach(batch);
};
document.addEventListener("paste", (event) => {
  if (locked() || busy || $("dialog[open]")) return;
  if (credential.test(event.clipboardData?.getData("text/plain") || "")) {
    event.preventDefault();
    notify("\u68C0\u6D4B\u5230\u7591\u4F3C\u5BC6\u94A5\uFF0C\u5DF2\u53D6\u6D88\u7C98\u8D34\u3002\u8BF7\u52FF\u5728\u624B\u8BB0\u4E2D\u586B\u5199\u5BC6\u94A5\u3002");
    return;
  }
  const batch = Array.from(event.clipboardData?.files || []);
  if (batch.length) {
    event.preventDefault();
    attach(batch);
  }
});
document.addEventListener("dragover", (event) => {
  if (!event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  if (!busy && !locked() && !$("dialog[open]")) desk.classList.add("is-over");
});
document.addEventListener("dragleave", (event) => {
  if (!event.relatedTarget) desk.classList.remove("is-over");
});
document.addEventListener("drop", (event) => {
  desk.classList.remove("is-over");
  if (!event.dataTransfer.files.length) return;
  event.preventDefault();
  if (!locked() && !$("dialog[open]")) attach(Array.from(event.dataTransfer.files));
});
function paragraphs(visitor = false) {
  const used = /* @__PURE__ */ new Set(), blocks = [];
  const visible = (photo) => !visitor || follows(photo);
  for (const line of body.value.split("\n")) {
    const ref = line.trim().match(marker);
    if (!ref) {
      if (line.trim()) blocks.push(line);
      continue;
    }
    const i = Number(ref[2]) - 1;
    if (!photos[i] || used.has(i) || markerFor(i) !== ref[0]) return null;
    used.add(i);
    if (visible(photos[i])) blocks.push(i);
  }
  const first = photos.findIndex(visible);
  if (kind.value === "article" && first >= 0 && !used.has(first)) {
    blocks.unshift(first);
    used.add(first);
  }
  for (let i = 0; i < photos.length; i++) if (!used.has(i) && visible(photos[i])) blocks.push(i);
  return blocks;
}
function clearPreview() {
  const article = $("#reading article");
  article.querySelectorAll("video").forEach(detachVideo);
  article.replaceChildren();
}
function preview(visitor) {
  const blocks = paragraphs(visitor);
  if (!blocks) return notify(markerError);
  if (hasCredential()) return notify("\u8BF7\u79FB\u9664\u7591\u4F3C\u5BC6\u94A5\u3002");
  clearPreview();
  notify();
  const toggle = $("#preview-switch");
  $("#preview-mode").textContent = visitor ? "\u8BBF\u5BA2\u9884\u89C8" : isPublic() ? "\u7AD9\u4E3B\u9884\u89C8" : "\u4EC5\u81EA\u5DF1\u53EF\u89C1";
  toggle.hidden = !isPublic() || photos.every(follows);
  toggle.textContent = visitor ? "\u67E5\u770B\u5168\u90E8" : "\u8BBF\u5BA2\u9884\u89C8";
  toggle.onclick = () => preview(!visitor);
  const article = $("#reading article");
  article.className = kind.value;
  const meta = element2("div", (kind.value === "article" ? "\u6587\u7AE0" : "\u76F8\u518C") + "\u3000\xB7\u3000" + locations[scene.value] + "\u3000\xB7\u3000" + date.value.replaceAll("-", "."));
  meta.className = "by";
  article.append(element2("h2", title.value.trim() || "\u672A\u547D\u540D\u624B\u8BB0"), meta);
  const shown = visitor ? photos.filter(follows) : photos;
  for (const block of blocks) {
    if (typeof block === "string") {
      article.append(element2("p", block));
      continue;
    }
    const item = photos[block], number = shown.indexOf(item) + 1;
    article.append(isVideo(item) ? videoPreview(item, number) : photoImage(block, number));
  }
  if (visitor && kind.value === "album" && !shown.length) article.append(element2("p", albumError));
  if (!$("#reading").open) $("#reading").showModal();
  $("#reading").scrollTop = 0;
}
$("#preview").onclick = () => preview(isPublic());
$("#reading").onclose = clearPreview;
function validate() {
  const blocks = paragraphs();
  if (hasCredential()) return "\u8BF7\u79FB\u9664\u7591\u4F3C\u5BC6\u94A5\u3002";
  if (photos.some((p) => !validPhoto(p.value))) return "\u8BF7\u79FB\u9664\u65E7\u8349\u7A3F\u4E2D\u65E0\u6CD5\u8BFB\u53D6\u7684\u7167\u7247\u6216\u89C6\u9891\u5E76\u91CD\u65B0\u6DFB\u52A0\u3002";
  if (!title.value.trim()) {
    title.focus();
    return "\u8BF7\u8F93\u5165\u6807\u9898\u3002";
  }
  if (!blocks) return markerError;
  if (kind.value === "article" && !blocks.some((item) => typeof item === "string")) {
    body.focus();
    return "\u8BF7\u586B\u5199\u6587\u7AE0\u6B63\u6587\u3002\u53EA\u60F3\u4E0A\u4F20\u7167\u7247\u6216\u89C6\u9891\uFF0C\u53EF\u5207\u6362\u5230\u300C\u76F8\u518C\u300D\u3002";
  }
  if (kind.value === "album" && !photos.length) return "\u8BF7\u81F3\u5C11\u6DFB\u52A0\u4E00\u5F20\u7167\u7247\u6216\u4E00\u6BB5\u89C6\u9891\u3002";
  if (kind.value === "album" && isPublic() && !photos.some(follows)) return albumError + "\u4E5F\u53EF\u4EE5\u5C06\u76F8\u518C\u8BBE\u4E3A\u300C\u4EC5\u81EA\u5DF1\u300D\u3002";
}
async function commit(removing) {
  if (busy || locked() || removing && !previous) return;
  const turn = generation;
  if (!removing) {
    const invalid = validate();
    if (invalid) return notify(invalid);
  }
  notify();
  const item = removing ? null : snapshot();
  const action = removing ? "\u5220\u9664" : $("#submit span").textContent;
  const heading2 = action + "\u300C" + (removing ? previous.title : title.value.trim()) + "\u300D\uFF1F";
  let details;
  if (removing) details = "\u624B\u8BB0\u3001\u5176\u4E2D\u7684\u7167\u7247\u548C\u89C6\u9891\u4EE5\u53CA\u5BF9\u5E94\u7684\u672C\u673A\u8349\u7A3F\u5C06\u88AB\u5220\u9664\u3002\u82E5\u53EA\u60F3\u505C\u6B62\u516C\u5F00\uFF0C\u53EF\u53D6\u6D88\u5E76\u6539\u4E3A\u300C\u4EC5\u81EA\u5DF1\u300D\u3002";
  else if (isPublic()) {
    details = "\u6240\u6709\u4EBA\u90FD\u80FD\u5728\u300C" + locations[scene.value] + "\u300D\u9605\u8BFB\u8FD9" + (activeKind === "album" ? "\u672C\u76F8\u518C" : "\u7BC7\u6587\u7AE0") + "\u3002\n" + photoSummary();
    if (photos.some((item2) => isVideo(item2) && follows(item2))) details += "\n\u516C\u5F00\u89C6\u9891\u4F1A\u4FDD\u7559\u539F\u6587\u4EF6\u4E2D\u7684\u62CD\u6444\u4F4D\u7F6E\u7B49\u4FE1\u606F\uFF0C\u8BF7\u786E\u8BA4\u53EF\u4EE5\u5206\u4EAB\u3002";
  } else details = "\u624B\u8BB0\u548C\u5168\u90E8\u5F71\u50CF\u4EC5\u81EA\u5DF1\u53EF\u89C1\u3002" + (previous?.visibility === "public" ? "\u539F\u516C\u5F00\u94FE\u63A5\u5C06\u5931\u6548\uFF0C\u8BBF\u5BA2\u5DF2\u4FDD\u5B58\u7684\u526F\u672C\u65E0\u6CD5\u6536\u56DE\u3002" : "\u4EE5\u540E\u53EF\u5728\u300C\u624B\u8BB0\u7BA1\u7406\u300D\u4E2D\u6539\u4E3A\u516C\u5F00\u3002");
  if (!await confirmAction(heading2, details, removing ? "\u786E\u8BA4\u5220\u9664" : action) || stale(turn)) return;
  lock(true);
  try {
    await saveDraft();
    if (stale(turn)) return;
    notify("\u6B63\u5728\u4FDD\u5B58\u2026");
    const result = await publishEntry({ previous, entry: item, progress: notify });
    if (stale(turn)) return;
    const cleared = await drafts((s) => s.delete(result.id), true).then(() => true, () => false);
    if (stale(turn)) return;
    load();
    if (!cleared) notify("\u64CD\u4F5C\u6210\u529F\u3002\u672C\u673A\u8349\u7A3F\u672A\u80FD\u6E05\u9664\uFF0C\u8BF7\u52FF\u91CD\u590D\u63D0\u4EA4\u3002");
    showReceipt(result, removing);
  } catch (error) {
    if (!stale(turn)) notify(error.message || "\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u8BD5\u3002");
  } finally {
    if (!stale(turn)) lock(false);
  }
}
desk.onsubmit = (event) => {
  event.preventDefault();
  commit(false);
};
$("#remove").onclick = () => commit(true);
function showReceipt(result, removing) {
  const receipt = $("#receipt"), description = $("#receipt p"), link = $("#receipt a");
  const edit = $("#receipt-edit"), visible = result.expected?.visibility === "public";
  $("#receipt-title").textContent = removing ? "\u624B\u8BB0\u5DF2\u5220\u9664" : visible ? "\u5DF2\u516C\u5F00\u53D1\u5E03" : "\u5DF2\u79C1\u5BC6\u4FDD\u5B58";
  description.textContent = removing ? "\u8FD9\u7BC7\u624B\u8BB0\u548C\u5176\u4E2D\u7684\u5F71\u50CF\u5DF2\u5220\u9664\u3002" : visible ? "\u8BBF\u5BA2\u73B0\u5728\u53EF\u4EE5\u9605\u8BFB\u8FD9\u7BC7\u624B\u8BB0\u3002" : "\u4EC5\u81EA\u5DF1\u53EF\u89C1\u3002\u4EE5\u540E\u53EF\u5728\u300C\u624B\u8BB0\u7BA1\u7406\u300D\u4E2D\u67E5\u770B\u548C\u4FEE\u6539\u3002";
  link.hidden = !visible;
  if (visible) link.href = result.url;
  else link.removeAttribute("href");
  edit.hidden = visible || removing;
  edit.onclick = edit.hidden ? null : () => {
    receipt.close();
    switchTo(result.expected);
  };
  receipt.showModal();
}
function onLock2() {
  generation++;
  lock(true);
  clearTimeout(saveTimer);
  if (id && revision !== saved && !hasCredential()) interrupted = { id, previous, entry: snapshot() };
  saved = ++revision;
  id = previous = null;
  openDrafts.clear();
  clearPreview();
  photos.forEach(release);
  photos = [];
  desk.reset();
  notify();
  for (const node of document.querySelectorAll("#grid,#photo-audience,#draft-list,#draft-count,#question-title,#question-detail,#receipt-title,#receipt p")) {
    node.replaceChildren();
  }
  $("#receipt a").removeAttribute("href");
  $("#receipt-edit").onclick = null;
}
async function onUnlock(content) {
  const turn = generation;
  const params2 = new URLSearchParams(location.search);
  const target = params2.get("edit");
  const entry = target && content.entries.find((item) => item.id === target);
  const draftID = params2.get("draft");
  const draft = interrupted || (draftID || target) && await drafts((s) => s.get(draftID || target)).catch(() => null);
  if (stale(turn)) return;
  const nextScene = Object.hasOwn(locations, params2.get("scene")) ? params2.get("scene") : initialScene;
  load(entry || null, draft || null, nextScene);
  if (interrupted) {
    interrupted = null;
    changed();
  } else if (target && !entry && !draft) notify("\u627E\u4E0D\u5230\u8FD9\u7BC7\u624B\u8BB0\uFF0C\u5DF2\u6253\u5F00\u7A7A\u767D\u7A3F\u3002\u8BF7\u5230\u300C\u624B\u8BB0\u7BA1\u7406\u300D\u5237\u65B0\u5217\u8868\u3002");
  else if (draftID && !draft) notify("\u6B64\u6D4F\u89C8\u5668\u4E2D\u672A\u627E\u5230\u5BF9\u5E94\u8349\u7A3F\u3002");
  lock(false);
}
async function start() {
  if (window.self !== window.top) throw Error("\u8BF7\u5728\u72EC\u7ACB\u7A97\u53E3\u6253\u5F00\u5199\u4F5C\u53F0\u3002");
  const content = await initPublishing({ onLock: onLock2, onUnlock, onEdit: (entry) => switchTo(entry), onNew: (type) => switchTo(null, null, type) });
  await onUnlock(content);
}
start().catch((error) => {
  state.textContent = "\u5199\u4F5C\u53F0\u6682\u65F6\u65E0\u6CD5\u4F7F\u7528";
  notify(error.message || "\u8BF7\u5237\u65B0\u540E\u518D\u8BD5\u3002");
});
