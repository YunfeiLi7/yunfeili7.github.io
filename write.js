// publish-core.js
var login = "YunfeiLi7";
var ownerID = 187239924;
var repoID = 1509550181;
var repo = "/repos/" + login + "/yunfeili7.github.io";
var git = repo + "/git";
var author = { name: login, email: ownerID + "+" + login + "@users.noreply.github.com" };
var MiB = 1024 * 1024;
var validID = (id2) => typeof id2 === "string" && /^[\w-]{1,100}$/.test(id2);
var imagePath = /^assets\/photos\/[\p{L}\p{N}_. ()-]+\.(?:jpe?g|webp|png|avif)$/iu;
var generated = /^assets\/photos\/entry-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.jpg$/;
function fail(message, status = 422) {
  throw Object.assign(new Error(message), { status });
}
function check(value) {
  if (!value) fail("\u65E0\u6CD5\u786E\u8BA4 GitHub \u4E0A\u7684\u624B\u8BB0\u7248\u672C\uFF0C\u8BF7\u5237\u65B0\u540E\u91CD\u8BD5\u3002", 502);
}
function shaOf(object) {
  check(typeof object?.sha === "string" && /^[a-f0-9]{40}$/.test(object.sha));
  return object.sha;
}
async function verifyOwner(api) {
  const user = await api("/user");
  if (user?.id !== ownerID || user.login !== login) fail("\u53EA\u6709\u7AD9\u4E3B @" + login + " \u53EF\u4EE5\u53D1\u5E03\u3002", 403);
  const info = await api(repo);
  if (info?.id !== repoID || info.owner?.id !== ownerID || info.permissions?.push !== true || info.archived || info.disabled) fail("\u65E0\u6CD5\u5199\u5165\u535A\u5BA2\u4ED3\u5E93\uFF0C\u8BF7\u68C0\u67E5\u8D26\u53F7\u548C\u4ED3\u5E93\u6743\u9650\u3002", 403);
  return { login, id: ownerID };
}
async function headOf(api) {
  const ref = await api(git + "/ref/heads/main");
  check(ref?.ref === "refs/heads/main" && ref.object?.type === "commit");
  return shaOf(ref.object);
}
async function snapshot(api) {
  const head = await headOf(api);
  const commit2 = await api(git + "/commits/" + head);
  check(shaOf(commit2) === head);
  const base = shaOf(commit2.tree);
  const root = await api(git + "/trees/" + base);
  check(shaOf(root) === base && !root.truncated && Array.isArray(root.tree));
  const item = root.tree.find((file2) => file2.path === "content.json");
  check(item?.type === "blob" && item.mode === "100644");
  const blob = await api(git + "/blobs/" + shaOf(item));
  check(shaOf(blob) === item.sha && blob.encoding === "base64" && typeof blob.content === "string");
  let content2;
  try {
    const raw = atob(blob.content);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    content2 = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    fail("\u65E0\u6CD5\u8BFB\u53D6\u4ED3\u5E93\u4E2D\u7684 content.json\uFF0C\u8BF7\u5148\u68C0\u67E5\u6587\u4EF6\u683C\u5F0F\u3002", 502);
  }
  check(content2?.author && Array.isArray(content2.entries) && Array.isArray(content2.samples) && typeof content2.showSamples === "boolean");
  const ids = /* @__PURE__ */ new Set();
  for (const row of [...content2.entries, ...content2.samples]) {
    check(validID(row?.id) && !ids.has(row.id) && Array.isArray(row.photos) && row.photos.every((url) => typeof url === "string" && imagePath.test(url)));
    ids.add(row.id);
  }
  return { head, base, content: content2 };
}
async function loadContent(api) {
  return (await snapshot(api)).content;
}
function sameEntry(current, previous2) {
  return current && Object.keys(previous2).length === Object.keys(current).length && Object.keys(current).every((key) => Object.hasOwn(previous2, key) && JSON.stringify(current[key]) === JSON.stringify(previous2[key]));
}
async function prepare(entry, old, uploads) {
  const { id: id2, scene: scene2, kind: kind2, date: date2, title: title2, body: body2, photos: photos2 } = entry;
  if (!validID(id2) || old && id2 !== old.id) fail("\u8BF7\u68C0\u67E5\u8FD9\u7BC7\u624B\u8BB0\u7684\u7F16\u53F7\u3002");
  if (!["mountain", "sea", "moon"].includes(scene2)) fail("\u8BF7\u9009\u62E9\u5C71\u3001\u6D77\u6216\u6708\u3002");
  if (!["article", "album"].includes(kind2)) fail("\u8BF7\u9009\u62E9\u6587\u7AE0\u6216\u76F8\u518C\u3002");
  if (old && kind2 !== old.kind) fail("\u6587\u7AE0\u548C\u76F8\u518C\u72EC\u7ACB\u4FDD\u5B58\uFF0C\u8BF7\u53E6\u5EFA\u4E00\u7BC7\u6587\u7AE0\u6216\u4E00\u672C\u76F8\u518C\u3002");
  if (typeof date2 !== "string" || !/^(?!0000)\d{4}-\d\d-\d\d$/.test(date2) || !Number.isFinite(Date.parse(date2)) || new Date(date2).toISOString().slice(0, 10) !== date2) {
    fail("\u8BF7\u586B\u5199\u6709\u6548\u65E5\u671F\u3002");
  }
  if (typeof title2 !== "string" || !title2.trim() || title2.length > 160 || /[\r\n]/.test(title2)) {
    fail("\u8BF7\u586B\u5199\u5355\u884C\u6807\u9898\uFF0C\u6700\u591A 160 \u5B57\u3002");
  }
  if (typeof body2 !== "string" || body2.length > 1e5) fail("\u6B63\u6587\u6700\u591A 100000 \u5B57\u3002");
  if (!Array.isArray(photos2) || photos2.length > 12) fail("\u6BCF\u7BC7\u624B\u8BB0\u6700\u591A\u53EF\u9009 12 \u5F20\u7167\u7247\u3002");
  if (kind2 === "album" && !photos2.length) fail("\u8BF7\u4E3A\u76F8\u518C\u6DFB\u52A0\u7167\u7247\u3002");
  const markers = /* @__PURE__ */ new Set();
  let hasText = false;
  for (const line of body2.split(/\r\n?|\n/)) {
    const marker2 = line.trim().match(/^\[\[照片(\d+)\]\]$/);
    if (!marker2) {
      if (line.trim()) hasText = true;
      continue;
    }
    const n = Number(marker2[1]);
    if (!n || n > photos2.length || marker2[1] !== String(n) || markers.has(n)) {
      fail("\u6B63\u6587\u4E2D\u7684\u7167\u7247\u7F16\u53F7\u91CD\u590D\u6216\u65E0\u6548\uFF0C\u8BF7\u68C0\u67E5\u540E\u91CD\u8BD5\u3002");
    }
    markers.add(n);
  }
  if (kind2 === "article" && !hasText) fail("\u8BF7\u5199\u4E0B\u6587\u7AE0\u5185\u5BB9\u3002");
  const paths = [];
  let bytes = 0;
  for (const photo of photos2) {
    if (typeof photo === "string") {
      if (!old?.photos.includes(photo) || paths.includes(photo)) fail("\u53EA\u80FD\u4FDD\u7559\u672C\u7BC7\u5DF2\u6709\u7684\u7167\u7247\uFF0C\u4E14\u4E0D\u80FD\u91CD\u590D\u3002");
      paths.push(photo);
      continue;
    }
    if (!(photo instanceof Blob) || photo.type !== "image/jpeg") fail("\u8BF7\u91CD\u65B0\u9009\u62E9\u7167\u7247\u3002");
    bytes += photo.size;
    if (photo.size > 6 * MiB || bytes > 24 * MiB) fail("\u6BCF\u5F20\u7167\u7247\u6700\u5927 6 MiB\uFF0C\u65B0\u589E\u5408\u8BA1\u6700\u5927 24 MiB\u3002", 413);
    const data = new Uint8Array(await photo.arrayBuffer());
    if (data.length < 5 || data[0] !== 255 || data[1] !== 216 || data[2] !== 255 || data.at(-2) !== 255 || data.at(-1) !== 217) fail("\u7167\u7247\u683C\u5F0F\u6709\u8BEF\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u3002");
    const path = "assets/photos/entry-" + crypto.randomUUID() + ".jpg";
    paths.push(path);
    uploads.push({ path, data });
  }
  return { ...old, id: id2, scene: scene2, kind: kind2, date: date2, title: title2.trim(), body: body2.replace(/\r\n?/g, "\n").trim(), photos: paths };
}
async function applyChange(content2, change, uploads, tree) {
  if (!change || Object.keys(change).length !== 2) fail("\u8BF7\u68C0\u67E5\u53D1\u5E03\u5185\u5BB9\u3002");
  if (Object.hasOwn(change, "showSamples")) {
    if (typeof change.showSamples !== "boolean" || typeof change.previousShowSamples !== "boolean") {
      fail("\u8BF7\u68C0\u67E5\u793A\u4F8B\u663E\u793A\u8BBE\u7F6E\u3002");
    }
    if (content2.showSamples !== change.previousShowSamples) fail("\u793A\u4F8B\u8BBE\u7F6E\u5DF2\u53D8\u52A8\uFF0C\u8BF7\u5237\u65B0\u540E\u91CD\u8BD5\u3002", 409);
    content2.showSamples = change.showSamples;
    return "Update sample visibility";
  }
  const { previous: previous2, entry } = change;
  if (previous2 === null && validID(entry?.id)) {
    if ([...content2.entries, ...content2.samples].some((row) => row.id === entry.id)) {
      fail("\u8FD9\u7BC7\u624B\u8BB0\u7684\u7F16\u53F7\u5DF2\u5B58\u5728\uFF0C\u8BF7\u5148\u68C0\u67E5\u5DF2\u53D1\u5E03\u5217\u8868\u3002", 409);
    }
    content2.entries.unshift(await prepare(entry, null, uploads));
    return "Publish journal entry";
  }
  if (!validID(previous2?.id) || entry !== null && !entry) fail("\u8BF7\u68C0\u67E5\u53D1\u5E03\u5185\u5BB9\u3002");
  const index = content2.entries.findIndex((row) => row.id === previous2.id);
  const old = content2.entries[index];
  if (!sameEntry(old, previous2)) fail("\u8FD9\u7BC7\u624B\u8BB0\u5DF2\u88AB\u4FEE\u6539\u6216\u5220\u9664\uFF0C\u8BF7\u4FDD\u7559\u8349\u7A3F\u5E76\u91CD\u65B0\u8F7D\u5165\u3002", 409);
  if (entry === null) content2.entries.splice(index, 1);
  else content2.entries[index] = await prepare(entry, old, uploads);
  const used = new Set([...content2.entries, ...content2.samples].flatMap((row) => row.photos));
  for (const path of new Set(old.photos)) {
    if (generated.test(path) && !used.has(path)) tree.push(file(path, null));
  }
  return entry ? "Edit journal entry" : "Remove journal entry";
}
function base64(bytes) {
  if (bytes.toBase64) return bytes.toBase64();
  let result = "";
  for (let i = 0; i < bytes.length; i += 12288) {
    result += btoa(String.fromCharCode(...bytes.subarray(i, i + 12288)));
  }
  return result;
}
function file(path, sha) {
  return { path, mode: "100644", type: "blob", sha };
}
async function commitChange(api, change, progress = () => {
}) {
  progress("\u6B63\u5728\u6838\u5BF9\u7AD9\u4E3B\u4E0E\u6700\u65B0\u7248\u672C\u2026");
  await verifyOwner(api);
  const { head, base, content: content2 } = await snapshot(api);
  const uploads = [], tree = [];
  const message = await applyChange(content2, change, uploads, tree);
  async function stage(path, encoding, content3) {
    const blob = await api(git + "/blobs", "POST", { encoding, content: content3 });
    tree.push(file(path, shaOf(blob)));
  }
  for (const [i, upload] of uploads.entries()) {
    progress("\u6B63\u5728\u4E0A\u4F20\u7167\u7247 " + (i + 1) + " / " + uploads.length + "\u2026");
    await stage(upload.path, "base64", base64(upload.data));
  }
  progress("\u6B63\u5728\u63D0\u4EA4\u624B\u8BB0\u2026");
  await stage("content.json", "utf-8", JSON.stringify(content2, null, 2) + "\n");
  const root = await api(git + "/trees", "POST", { base_tree: base, tree });
  const commit2 = await api(git + "/commits", "POST", {
    message,
    tree: shaOf(root),
    parents: [head],
    author,
    committer: author
  });
  const sha = shaOf(commit2);
  try {
    const ref = await api(git + "/refs/heads/main", "PATCH", { sha, force: false });
    check(ref?.ref === "refs/heads/main" && ref.object?.sha === sha);
  } catch (error) {
    if (error.status === 409 || error.status === 422) {
      fail("GitHub \u672A\u63A5\u53D7\u6B64\u6B21\u63D0\u4EA4\u3002\u8BF7\u68C0\u67E5\u6700\u65B0\u7248\u672C\u548C\u5206\u652F\u6743\u9650\uFF0C\u518D\u91CD\u8BD5\u3002", 409);
    }
    if (error.status && error.status < 500 || await headOf(api).catch(() => null) !== sha) throw error;
  }
  return { sha, content: content2 };
}

// publish.js
var site = "https://yunfeili7.github.io";
var local = location.origin === "http://127.0.0.1:4319";
var online = location.origin === site;
var names = { mountain: "\u5C71", sea: "\u6D77", moon: "\u6708" };
var settings = "https://github.com/settings/personal-access-tokens/new?name=Shanwai&target_name=YunfeiLi7&expires_in=30&contents=write";
var runs = "https://github.com/YunfeiLi7/yunfeili7.github.io/actions/workflows/pages.yml";
var panel = document.querySelector("#publish-panel");
var account = document.querySelector("#account");
var gate = document.querySelector("#owner-gate");
var gateMessage = document.querySelector("#gate-message");
var gateConnect = document.querySelector("#gate-connect");
var main = document.querySelector("#writer-main");
var heading = document.querySelector("#heading");
var content;
var session;
var publishing = false;
var epoch = 0;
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
function link(label, url) {
  const a = element("a", label);
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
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
function failure(message, status) {
  return Object.assign(new Error(message), { status });
}
function github(token) {
  return async (path, method = "GET", data) => {
    if (!online || !/^\/(user$|repos\/YunfeiLi7\/yunfeili7\.github\.io(?:\/|$))/.test(path))
      throw Error("\u8BF7\u4ECE\u535A\u5BA2\u7684\u5199\u4F5C\u5165\u53E3\u8FDE\u63A5 GitHub\u3002");
    let response;
    try {
      response = await fetch("https://api.github.com" + path, {
        method,
        cache: "no-store",
        redirect: "error",
        credentials: "omit",
        signal: AbortSignal.timeout(9e4),
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: "Bearer " + token,
          ...data ? { "Content-Type": "application/json" } : {}
        },
        body: data ? JSON.stringify(data) : void 0
      });
    } catch {
      throw Error("\u8FDE\u63A5 GitHub \u5931\u8D25\u3002\u8BF7\u68C0\u67E5\u7F51\u7EDC\uFF0C\u5E76\u5728\u91CD\u8BD5\u524D\u67E5\u770B\u624B\u8BB0\u7BA1\u7406\uFF0C\u786E\u8BA4\u662F\u5426\u5DF2\u7ECF\u63D0\u4EA4\u3002");
    }
    if (!response.ok) {
      const info = {
        401: "\u51ED\u636E\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u8FDE\u63A5 GitHub\u3002",
        403: "GitHub \u62D2\u7EDD\u4E86\u8BF7\u6C42\uFF0C\u8BF7\u68C0\u67E5\u4ED3\u5E93\u9009\u62E9\u548C Contents \u8BFB\u5199\u6743\u9650\uFF0C\u6216\u7A0D\u540E\u518D\u8BD5\u3002",
        404: "\u672A\u627E\u5230\u535A\u5BA2\u4ED3\u5E93\u6216\u6587\u4EF6\uFF0C\u8BF7\u786E\u8BA4\u5DF2\u9009\u62E9 yunfeili7.github.io\u3002",
        409: "\u4ED3\u5E93\u5185\u5BB9\u521A\u521A\u6709\u53D8\u52A8\uFF0C\u8BF7\u5148\u68C0\u67E5\u6700\u65B0\u7248\u672C\u3002",
        422: "GitHub \u672A\u63A5\u53D7\u8FD9\u6B21\u66F4\u6539\uFF0C\u8BF7\u68C0\u67E5\u6700\u65B0\u624B\u8BB0\u540E\u91CD\u8BD5\u3002",
        429: "\u8BF7\u6C42\u8FC7\u4E8E\u9891\u7E41\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002"
      };
      throw failure(info[response.status] || "GitHub \u6682\u65F6\u65E0\u6CD5\u5B8C\u6210\u8BF7\u6C42\u3002", response.status);
    }
    return response.json();
  };
}
async function localRequest(change) {
  const init = { cache: "no-store", credentials: "omit", redirect: "error", headers: { "X-Shanwai": "1" } };
  if (change) {
    const form = init.body = new FormData();
    init.method = "POST";
    const payload = { ...change };
    if (change.entry) {
      payload.entry = { ...change.entry, photos: change.entry.photos.map((photo, i) => {
        if (typeof photo === "string") return photo;
        form.append("photo-" + i, photo, "photo.jpg");
        return null;
      }) };
    }
    form.set("change", JSON.stringify(payload));
  }
  let response;
  try {
    response = await fetch(change ? "/author/publish" : "/author/content", init);
  } catch {
    throw Error("\u672C\u673A\u5199\u4F5C\u670D\u52A1\u8FDE\u63A5\u4E2D\u65AD\u3002\u8BF7\u91CD\u65B0\u6253\u5F00\u300C\u5199\u624B\u8BB0.cmd\u300D\uFF0C\u6838\u5BF9\u624B\u8BB0\u7BA1\u7406\u540E\u91CD\u8BD5\u3002");
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw failure(result?.error || "\u8BF7\u68C0\u67E5\u672C\u673A GitHub \u767B\u5F55\u3002", response.status);
  return result;
}
function lockDesk(message) {
  ++epoch;
  session = null;
  main.hidden = account.hidden = heading.hidden = true;
  for (const input of panel.querySelectorAll("input")) input.value = "";
  for (const box of document.querySelectorAll("dialog[open]")) box.close();
  gateMessage.textContent = message;
  gateConnect.disabled = false;
  gate.hidden = false;
}
function accountInfo() {
  if (!session) return;
  const box = dialog("\u7AD9\u4E3B\u8D26\u53F7");
  box.append(
    element("strong", "@YunfeiLi7"),
    element("p", local ? "\u6B63\u5728\u4F7F\u7528\u8FD9\u53F0\u7535\u8111\u7684 GitHub CLI \u767B\u5F55\u3002\u5199\u5B8C\u540E\uFF0C\u5173\u95ED\u542F\u52A8\u5199\u4F5C\u53F0\u7684\u547D\u4EE4\u7A97\u53E3\u5373\u53EF\u505C\u6B62\u672C\u673A\u670D\u52A1\u3002" : "\u53D1\u5E03\u51ED\u636E\u4EC5\u5728\u8FD9\u4E2A\u9875\u9762\u6682\u5B58\u3002\u65AD\u5F00\u8FDE\u63A5\u4E0D\u4F1A\u5220\u9664\u672C\u673A\u8349\u7A3F\u3002")
  );
  if (!local) box.append(button("\u65AD\u5F00\u8FDE\u63A5", () => lockDesk("\u5DF2\u65AD\u5F00\u8FDE\u63A5\u3002\u91CD\u65B0\u9A8C\u8BC1\u7AD9\u4E3B\u8EAB\u4EFD\u540E\u53EF\u7EE7\u7EED\u5199\u4F5C\u3002"), "pub-action"));
  box.showModal();
}
function authorize() {
  return new Promise((resolve, reject) => {
    const box = dialog("\u8FDE\u63A5 GitHub");
    let verified;
    let field;
    if (!online) {
      box.append(element("p", "\u9884\u89C8\u73AF\u5883\u4E0D\u80FD\u767B\u5F55\u3002\u8BF7\u6253\u5F00\u6B63\u5F0F\u5199\u4F5C\u53F0\u3002"), link("\u524D\u5F80\u5199\u4F5C\u53F0 \u2197", site + "/write.html"));
    } else {
      box.append(element("p", "\u4EC5\u7AD9\u4E3B @YunfeiLi7 \u53EF\u4EE5\u53D1\u5E03\u3002\u4F7F\u7528\u4EC5\u9650\u535A\u5BA2\u4ED3\u5E93\u7684\u7EC6\u7C92\u5EA6\u4EE4\u724C\uFF0C\u5173\u95ED\u6216\u5237\u65B0\u9875\u9762\u540E\u9700\u91CD\u65B0\u8FDE\u63A5\u3002"));
      const list = element("ol");
      const step = element("li");
      step.append(link("\u5728 GitHub \u521B\u5EFA\u4EE4\u724C \u2197", settings), "\uFF0C\u9009\u62E9 Only select repositories\u3002");
      list.append(
        step,
        element("li", "\u53EA\u52FE\u9009 yunfeili7.github.io\uFF0C\u786E\u8BA4 Contents \u4E3A Read and write\u3002"),
        element("li", "\u751F\u6210\u540E\u590D\u5236\u4EE4\u724C\uFF0C\u7C98\u8D34\u5230\u4E0B\u65B9\u3002\u8BF7\u52FF\u53D1\u7ED9\u4ED6\u4EBA\u3002")
      );
      field = element("input");
      field.type = "password";
      field.autocomplete = "off";
      field.spellcheck = false;
      field.placeholder = "github_pat_\u2026";
      field.setAttribute("aria-label", "GitHub \u7EC6\u7C92\u5EA6\u4EE4\u724C");
      field.addEventListener("paste", (e) => e.stopPropagation());
      box.append(list, field);
    }
    const status = element("p", null, "pub-status");
    status.setAttribute("role", "alert");
    const submit = button("\u9A8C\u8BC1\u7AD9\u4E3B\u8EAB\u4EFD", async () => {
      if (field && !/^github_pat_[A-Za-z0-9_]+$/.test(field.value.trim())) {
        status.textContent = "\u8BF7\u4F7F\u7528\u4EE5 github_pat_ \u5F00\u5934\u7684\u7EC6\u7C92\u5EA6\u4EE4\u724C\u3002";
        field.focus();
        return;
      }
      const api = github(field.value.trim());
      if (field) {
        field.value = "";
        field.disabled = true;
      }
      submit.disabled = true;
      status.textContent = "\u6B63\u5728\u6838\u5BF9\u7AD9\u4E3B\u8EAB\u4EFD\u2026";
      try {
        await verifyOwner(api);
        if (!box.open) return;
        verified = api;
        box.close("success");
      } catch (error) {
        status.textContent = error.message;
        if (field) field.disabled = false;
        submit.disabled = false;
      }
    }, "pub-action");
    if (online) box.append(status, submit);
    if (field) field.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit.click();
      }
    };
    box.addEventListener("close", () => {
      if (field) field.value = "";
      if (verified && box.returnValue === "success") resolve(verified);
      else reject(Error("\u4EC5\u7AD9\u4E3B\u53EF\u8FDB\u5165\uFF0C\u9A8C\u8BC1\u8EAB\u4EFD\u540E\u7EE7\u7EED\u3002"));
    }, { once: true });
    box.showModal();
    field?.focus();
  });
}
async function send(change, progress) {
  if (!session) throw Error("\u8BF7\u5148\u9A8C\u8BC1\u7AD9\u4E3B\u8EAB\u4EFD\u3002");
  if (publishing) throw Error("\u6B63\u5728\u63D0\u4EA4\u53E6\u4E00\u9879\u4FEE\u6539\u3002");
  publishing = true;
  account.inert = true;
  try {
    progress?.("\u6B63\u5728\u6838\u5BF9\u6700\u65B0\u624B\u8BB0\u5E76\u63D0\u4EA4\u5230 GitHub\u2026");
    const result = local ? await localRequest(change) : await commitChange(session, change, progress);
    content = result.content;
    return result.sha;
  } catch (error) {
    if ([401, 403].includes(error.status)) lockDesk(error.message);
    throw error;
  } finally {
    publishing = false;
    account.inert = false;
  }
}
async function publishEntry({ previous: previous2, entry, progress }) {
  const sha = await send({ previous: previous2 ?? null, entry: entry ?? null }, progress);
  const path = entry ? "post/" + encodeURIComponent(entry.id) : "home/" + previous2.scene;
  const id2 = entry?.id ?? previous2.id;
  return { sha, id: id2, expected: content.entries.find((row) => row.id === id2) ?? null, url: site + "/?published=" + sha + "#" + path };
}
function dashboard({ onEdit, onNew }) {
  if (!session) return;
  const box = dialog("\u624B\u8BB0\u7BA1\u7406");
  const notice = element("p", "\u6B63\u5728\u8BFB\u53D6\u624B\u8BB0\u2026", "pub-status");
  notice.setAttribute("role", "status");
  const list = element("div", null, "pub-list");
  const prefs = element("div", null, "pub-prefs");
  box.append(notice, list, prefs, link("\u53D1\u5E03\u8FDB\u5EA6 \u2197", runs));
  box.showModal();
  function paint() {
    list.replaceChildren();
    const entries = [...content.entries].sort((a, b) => b.date.localeCompare(a.date));
    for (const [kind2, name] of [["article", "\u6587\u7AE0"], ["album", "\u76F8\u518C"]]) {
      const section = element("section");
      const items = entries.filter((entry) => entry.kind === kind2);
      const tools = element("div", null, "pub-tools");
      tools.append(
        element("h3", name + " \xB7 " + items.length),
        button("\u65B0\u5EFA" + name, () => {
          box.close();
          onNew(kind2);
        })
      );
      section.append(tools);
      if (!items.length) section.append(element("p", "\u8FD8\u6CA1\u6709\u53D1\u5E03" + name + "\u3002"));
      for (const entry of items) {
        const row = button("", () => {
          box.close();
          onEdit(entry);
        }, "pub-item");
        const text = element("span");
        text.append(element("strong", entry.title), element("small", names[entry.scene] + "\u3000" + entry.date));
        row.append(text, element("span", "\u7F16\u8F91"));
        section.append(row);
      }
      list.append(section);
    }
    const current = content.showSamples;
    const toggle = button(current ? "\u9690\u85CF\u793A\u4F8B" : "\u663E\u793A\u793A\u4F8B", async () => {
      if (!confirm((current ? "\u5728\u535A\u5BA2\u4E0A\u9690\u85CF\u793A\u4F8B\u624B\u8BB0\uFF1F" : "\u5728\u535A\u5BA2\u4E0A\u663E\u793A\u793A\u4F8B\u624B\u8BB0\uFF1F") + " \u4F60\u7684\u624B\u8BB0\u4E0D\u53D7\u5F71\u54CD\u3002")) return;
      toggle.disabled = true;
      list.inert = true;
      try {
        await send({ previousShowSamples: current, showSamples: !current }, (msg) => notice.textContent = msg);
        notice.textContent = "\u8BBE\u7F6E\u5DF2\u63D0\u4EA4\uFF0C\u7F51\u7AD9\u66F4\u65B0\u540E\u751F\u6548\u3002";
        paint();
      } catch (error) {
        notice.textContent = error.message;
      } finally {
        list.inert = toggle.disabled = false;
      }
    });
    prefs.replaceChildren(element("span", current ? "\u535A\u5BA2\u6B63\u5728\u663E\u793A\u793A\u4F8B" : "\u535A\u5BA2\u5DF2\u9690\u85CF\u793A\u4F8B"), toggle);
  }
  (local ? localRequest() : loadContent(session)).then((data) => {
    if (!box.open) return;
    content = data;
    notice.textContent = "";
    paint();
  }).catch((err) => {
    if (!box.open) return;
    if (err.status === 401 || err.status === 403) lockDesk(err.message);
    notice.textContent = err.message;
  });
}
async function initPublishing(handlers) {
  if (window.self !== window.top) throw Error("\u8BF7\u5728\u72EC\u7ACB\u7A97\u53E3\u6253\u5F00\u5199\u4F5C\u53F0\u3002");
  const manage = button("\u624B\u8BB0\u7BA1\u7406", () => dashboard(handlers));
  const identity = button(local ? "\u672C\u673A\u5DF2\u8FDE\u63A5" : "\u5DF2\u8FDE\u63A5", accountInfo, "pub-account is-online");
  identity.title = "YunfeiLi7 \xB7 \u7AD9\u4E3B";
  account.replaceChildren(manage, identity);
  const params2 = new URLSearchParams(location.search), scene2 = params2.get("scene");
  const back = params2.get("kind") === "album" ? "albums" : Object.hasOwn(names, scene2) ? "home/" + scene2 : "home";
  document.querySelector("#home").href = document.querySelector("#gate-return").href = (local ? site + "/" : "./") + "#" + back;
  gateConnect.textContent = local ? "\u91CD\u65B0\u8FDE\u63A5" : "\u8FDE\u63A5 GitHub";
  gateConnect.disabled = false;
  return new Promise((resolve) => {
    async function unlock() {
      const turn = ++epoch;
      gateConnect.disabled = true;
      try {
        const api = local ? true : await authorize();
        if (turn !== epoch) return;
        gateMessage.textContent = local ? "\u6B63\u5728\u6838\u5BF9\u672C\u673A GitHub \u8D26\u53F7\u2026" : "\u6B63\u5728\u8BFB\u53D6\u624B\u8BB0\u2026";
        const data = local ? await localRequest() : await loadContent(api);
        if (turn !== epoch) return;
        if (!Array.isArray(data?.entries)) throw Error("\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6\u624B\u8BB0\uFF0C\u8BF7\u91CD\u8BD5\u3002");
        session = api;
        content = data;
        gate.hidden = true;
        main.hidden = account.hidden = heading.hidden = false;
        resolve(data);
      } catch (error) {
        if (turn !== epoch) return;
        gateMessage.textContent = error.message;
        gateConnect.disabled = false;
      }
    }
    gateConnect.onclick = unlock;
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
var locations = { mountain: "\u5C71 \xB7 \u63A2\u7D22", sea: "\u6D77 \xB7 \u81EA\u7531", moon: "\u6708 \xB7 \u72EC\u5904" };
var params = new URLSearchParams(location.search);
var initialScene = Object.hasOwn(locations, params.get("scene")) ? params.get("scene") : "mountain";
var initialKind = params.get("kind") === "album" ? "album" : "article";
var kindNames = { article: "\u6587\u7AE0", album: "\u76F8\u518C" };
var openDrafts = /* @__PURE__ */ new Map();
var activeKind = initialKind;
var locked = () => $("#writer-main").hidden;
var local2 = location.hostname === "127.0.0.1" || location.hostname === "localhost";
var maxPhotos = 12;
var MiB2 = 1024 * 1024;
var marker = /^\[\[照片(\d+)\]\]$/;
var hint = $("#photo-hint").textContent;
var credential = /(?:github_pat_|gh[pousr]_)[\w-]{6,}/i;
var previous = null;
var id;
var photos = [];
var busy = true;
var revision = 0;
var saved = 0;
var saveTimer;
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
  $("#home").href = (local2 ? "https://yunfeili7.github.io/" : "./") + "#home/" + scene.value;
}
function snapshot2() {
  return {
    id,
    scene: scene.value,
    kind: activeKind,
    date: date.value,
    title: title.value,
    body: body.value,
    photos: photos.map((photo) => photo.value)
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
  const count = await drafts((s) => s.count()).catch(() => 0);
  $("#draft-count").textContent = count || "";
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
    state.textContent = "\u7591\u4F3C\u4EE4\u724C\uFF0C\u8BF7\u79FB\u9664\u540E\u518D\u4FDD\u5B58";
    return;
  }
  state.textContent = "\u5C1A\u672A\u4FDD\u5B58";
  saveTimer = setTimeout(saveDraft, 600);
}
async function saveDraft() {
  clearTimeout(saveTimer);
  if (hasCredential()) return false;
  if (saved === revision) return true;
  const turn = revision;
  const row = { id, previous, entry: snapshot2(), updated: Date.now() };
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
  if (!title.value && !body.value && !photos.length) return notify("\u5148\u5199\u4E00\u70B9\u6587\u5B57\u6216\u6DFB\u52A0\u7167\u7247\u3002");
  if (hasCredential()) return notify("\u8BF7\u79FB\u9664\u7591\u4F3C GitHub \u4EE4\u724C\u540E\u518D\u4FDD\u5B58\u3002");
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
  if (busy && id || revision !== saved) {
    event.preventDefault();
    event.returnValue = true;
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && revision !== saved) saveDraft();
});
function countText() {
  const length = body.value.replace(/^[ \t]*\[\[照片\d+\]\][ \t]*$/gm, "").replace(/\s/g, "").length;
  $("#length").textContent = length.toLocaleString("zh-CN") + " \u5B57";
}
function setKind() {
  const album = kind.value === "album";
  title.placeholder = album ? "\u76F8\u518C\u540D\u79F0" : "\u6587\u7AE0\u6807\u9898";
  body.placeholder = album ? "\u4E3A\u8FD9\u4E9B\u7167\u7247\u5199\u51E0\u53E5\u8BDD\uFF08\u9009\u586B\uFF09" : "\u4ECA\u5929\u60F3\u8BB0\u4E0B\u4EC0\u4E48\uFF1F";
  body.required = !album;
}
function load(entry = null, draft = null, nextScene = scene.value, nextKind = activeKind) {
  clearTimeout(saveTimer);
  saved = ++revision;
  notify();
  previous = draft ? draft.previous : entry;
  const item = draft?.entry || entry;
  id = item?.id || "post-" + crypto.randomUUID();
  activeKind = item?.kind || nextKind;
  kind.value = activeKind;
  openDrafts.set(activeKind, { id, previous });
  scene.value = item?.scene || nextScene;
  date.value = item?.date || today();
  title.value = item?.title || "";
  body.value = item?.body || "";
  body.setSelectionRange(body.value.length, body.value.length);
  photos.forEach(release);
  photos = (item?.photos || []).map(asPhoto);
  $("#remove").hidden = !previous;
  $("#submit span").textContent = previous ? "\u66F4\u65B0" : "\u53D1\u5E03";
  $("#heading").textContent = (previous ? "\u7F16\u8F91" : "\u65B0\u5EFA") + kindNames[activeKind];
  $("#remove").textContent = "\u64A4\u4E0B" + kindNames[activeKind];
  $("#blank").lastChild.textContent = "\u65B0\u5EFA" + kindNames[activeKind];
  state.textContent = draft ? "\u5DF2\u6062\u590D\u672C\u673A\u8349\u7A3F" : "\u8349\u7A3F\u81EA\u52A8\u4FDD\u5B58\u5728\u672C\u673A";
  setKind();
  countText();
  paintPhotos();
  syncRoute(!!draft);
  countDrafts();
  window.scrollTo(0, 0);
}
async function switchTo(entry, draft, nextKind = activeKind, resume = false) {
  if (busy || locked()) return;
  lock(true);
  try {
    if (!await saveDraft() && !await confirmAction("\u653E\u5F03\u672A\u4FDD\u5B58\u7684\u4FEE\u6539\uFF1F", "\u5F53\u524D\u4FEE\u6539\u6CA1\u6709\u5B58\u5165\u8349\u7A3F\uFF0C\u5207\u6362\u540E\u5C06\u4E22\u5931\u3002", "\u653E\u5F03\u4FEE\u6539")) return;
    const tab = resume && openDrafts.get(nextKind);
    if (tab) entry = tab.previous;
    const lookup = tab?.id || entry?.id;
    if (lookup && !draft) draft = await drafts((s) => s.get(lookup)).catch(() => null);
    load(entry, draft, scene.value, nextKind);
  } finally {
    lock(false);
  }
}
async function listDrafts() {
  const list = $("#draft-list");
  const rows = await drafts((s) => s.getAll());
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
  take.append(element2("small", locations[row.entry.scene] + "\u3000" + new Date(row.updated).toLocaleString("zh-CN")));
  const discard = button2("\u5220\u9664", async () => {
    if (!await confirmAction("\u5220\u9664\u8FD9\u4EFD\u8349\u7A3F\uFF1F", "\u4EC5\u5220\u9664\u6B64\u6D4F\u89C8\u5668\u4E2D\u7684\u8349\u7A3F\uFF0C\u5DF2\u53D1\u5E03\u7684\u624B\u8BB0\u4E0D\u53D7\u5F71\u54CD\u3002", "\u5220\u9664\u8349\u7A3F")) return;
    try {
      await drafts((s) => s.delete(row.id), true);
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
  lock(true);
  try {
    if (!await saveDraft()) return notify("\u5F53\u524D\u8349\u7A3F\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u5185\u5BB9\u548C\u6D4F\u89C8\u5668\u5B58\u50A8\u3002");
    await listDrafts();
    drawer.showModal();
  } catch {
    notify("\u65E0\u6CD5\u8BFB\u53D6\u8349\u7A3F\uFF0C\u8BF7\u68C0\u67E5\u6D4F\u89C8\u5668\u7684\u5B58\u50A8\u6743\u9650\u3002");
  } finally {
    lock(false);
  }
};
$("#blank").onclick = () => {
  drawer.close();
  switchTo(null);
};
function asPhoto(value) {
  return { value, url: typeof value === "string" ? value : URL.createObjectURL(value) };
}
function release(photo) {
  if (photo.value instanceof Blob) URL.revokeObjectURL(photo.url);
}
function arrange(from, to) {
  const before = [...photos];
  const [item] = photos.splice(from, 1);
  if (to == null) release(item);
  else photos.splice(to, 0, item);
  body.value = body.value.split("\n").map((line) => {
    const ref = line.trim().match(marker);
    if (!ref || !before[Number(ref[1]) - 1]) return line;
    const index = photos.indexOf(before[Number(ref[1]) - 1]);
    return index < 0 ? "" : "[[\u7167\u7247" + (index + 1) + "]]";
  }).join("\n");
  paintPhotos();
  changed();
  (grid.children[to ?? Math.min(from, photos.length - 1)]?.firstElementChild || $("#drop")).focus();
}
function place(i) {
  const tag = "[[\u7167\u7247" + (i + 1) + "]]";
  const lines = body.value.split("\n");
  if (lines.some((line) => line.trim() === tag)) {
    body.value = lines.filter((line) => line.trim() !== tag).join("\n");
  } else {
    const pos = body.selectionEnd;
    const prefix = pos && body.value[pos - 1] !== "\n" ? "\n" : "";
    const insertion = prefix + tag + "\n";
    if (body.value.length + insertion.length > body.maxLength) return notify("\u8BF7\u7F29\u77ED\u6B63\u6587\u518D\u63D2\u5165\u7167\u7247\u3002");
    body.setRangeText(insertion, pos, pos, "end");
  }
  paintPhotos();
  changed();
  body.focus();
}
function photoImage(i) {
  const image = element2("img");
  image.alt = "\u7167\u7247 " + (i + 1);
  image.src = photos[i].url;
  return image;
}
function paintPhotos() {
  grid.replaceChildren();
  $("#drop").hidden = photos.length > 0;
  $("#pick-more").hidden = !photos.length || photos.length === maxPhotos;
  $("#photo-count").textContent = photos.length + " / " + maxPhotos;
  $("#photo-hint").textContent = photos.length ? "\u70B9\u7167\u7247\u53EF\u8BBE\u4E3A\u5C01\u9762\u3002\u5148\u628A\u5149\u6807\u653E\u5230\u6B63\u6587\u4E2D\uFF0C\u518D\u70B9\u300C\u63D2\u5165\u300D\u5373\u53EF\u7A7F\u63D2\u56FE\u7247\u3002" : hint;
  const tags = new Set(body.value.split("\n").map((line) => line.trim()));
  photos.forEach((photo, i) => {
    const tile = element2("div");
    tile.className = "photo";
    const number = i + 1;
    const cover = button2(i ? "\u5C06\u7167\u7247 " + number + " \u8BBE\u4E3A\u5C01\u9762" : "\u5C01\u9762\u7167\u7247", () => {
      if (i) arrange(i, 0);
    });
    cover.className = "cover";
    cover.setAttribute("aria-pressed", String(!i));
    cover.replaceChildren(photoImage(i), element2("span", i ? number : "1 \xB7 \u5C01\u9762"));
    const omit = button2("\u79FB\u9664\u7167\u7247 " + number, () => arrange(i, null), "cross");
    omit.className = "omit";
    const controls = element2("div");
    controls.className = "arrange";
    const prev = button2("\u524D\u79FB\u7167\u7247 " + number, () => arrange(i, i - 1), "left");
    const next = button2("\u540E\u79FB\u7167\u7247 " + number, () => arrange(i, i + 1), "right");
    prev.disabled = !i;
    next.disabled = number === photos.length;
    const inline = button2(tags.has("[[\u7167\u7247" + number + "]]") ? "\u79FB\u51FA\u6B63\u6587" : "\u63D2\u5165", () => place(i));
    controls.append(prev, inline, next);
    tile.append(cover, omit, controls);
    grid.append(tile);
  });
}
desk.oninput = (event) => {
  if (event.target === files) return;
  if (event.target.name === "kind") {
    const next = kind.value;
    kind.value = activeKind;
    if (activeKind !== next) switchTo(null, null, next, true);
    return;
  }
  if (event.target === body) countText();
  if (event.target.name === "scene") syncRoute(new URL(location.href).searchParams.has("draft"));
  changed();
};
body.onchange = () => {
  const tags = new Set(body.value.split("\n").map((line) => line.trim()));
  grid.querySelectorAll(".arrange button:nth-child(2)").forEach((b, i) => {
    b.title = b.textContent = tags.has("[[\u7167\u7247" + (i + 1) + "]]") ? "\u79FB\u51FA\u6B63\u6587" : "\u63D2\u5165";
    b.setAttribute("aria-label", b.title);
  });
};
async function photoCopy(file2) {
  const bytes = new Uint8Array(await file2.slice(0, 12).arrayBuffer());
  const signature = String.fromCharCode(...bytes);
  if (file2.type === "image/svg+xml" || /\.svgz?$/i.test(file2.name) || !(signature.startsWith("\xFF\xD8\xFF") || signature.startsWith("\x89PNG\r\n\n") || signature.startsWith("RIFF") && signature.endsWith("WEBP") || signature.slice(4, 8) === "ftyp")) {
    throw Error("\u8BF7\u9009\u62E9 JPG\u3001PNG\u3001WebP \u6216\u6D4F\u89C8\u5668\u53EF\u8BFB\u53D6\u7684 HEIC\u3001AVIF \u7167\u7247\u3002");
  }
  const src = URL.createObjectURL(file2);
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
async function attach(batch) {
  if (busy || !batch.length) return;
  if (photos.length + batch.length > maxPhotos) return notify("\u6700\u591A 12 \u5F20\uFF0C\u8FD8\u53EF\u6DFB\u52A0 " + (maxPhotos - photos.length) + " \u5F20\u3002");
  lock(true);
  const errors = /* @__PURE__ */ new Set();
  let total = photos.reduce((sum, p) => sum + (p.value.size || 0), 0);
  try {
    for (const [i, file2] of batch.entries()) {
      notify("\u6B63\u5728\u5904\u7406\u7167\u7247 " + (i + 1) + " / " + batch.length + " \u2026");
      try {
        const blob = await photoCopy(file2);
        if (blob.size > 6 * MiB2 || total + blob.size > 24 * MiB2) {
          errors.add("\u5DF2\u8DF3\u8FC7\u8FC7\u5927\u7684\u7167\u7247\uFF0C\u8F6C\u6362\u540E\u5355\u5F20\u6700\u591A 6 MiB\uFF0C\u65B0\u589E\u5408\u8BA1\u6700\u591A 24 MiB\u3002");
          continue;
        }
        total += blob.size;
        photos.push(asPhoto(blob));
        changed();
      } catch (error) {
        errors.add(error.message);
      }
    }
    paintPhotos();
    notify([...errors].join(" "));
  } finally {
    lock(false);
  }
}
$("#drop").onclick = $("#pick-more").onclick = () => files.click();
files.onchange = () => {
  const batch = Array.from(files.files);
  files.value = "";
  attach(batch);
};
desk.addEventListener("paste", (event) => {
  if ($("dialog[open]") || busy) return;
  if (credential.test(event.clipboardData?.getData("text/plain") || "")) {
    event.preventDefault();
    notify("\u68C0\u6D4B\u5230\u7591\u4F3C GitHub \u4EE4\u724C\uFF0C\u5DF2\u53D6\u6D88\u7C98\u8D34\u3002\u8BF7\u5728\u300C\u8FDE\u63A5 GitHub\u300D\u4E2D\u8F93\u5165\u3002");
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
function paragraphs() {
  const used = /* @__PURE__ */ new Set(), blocks = [];
  for (const line of body.value.split("\n")) {
    const ref = line.trim().match(marker);
    if (!ref) {
      if (line.trim()) blocks.push(line);
      continue;
    }
    const i = Number(ref[1]) - 1;
    if (!photos[i] || used.has(i) || String(i + 1) !== ref[1]) return null;
    used.add(i);
    blocks.push(i);
  }
  if (kind.value === "article" && photos.length && !used.has(0)) {
    blocks.unshift(0);
    used.add(0);
  }
  for (let i = 0; i < photos.length; i++) if (!used.has(i)) blocks.push(i);
  return blocks;
}
$("#preview").onclick = () => {
  const blocks = paragraphs();
  if (!blocks) return notify("\u8BF7\u68C0\u67E5\u6B63\u6587\u4E2D\u7684\u7167\u7247\u7F16\u53F7\uFF0C\u6BCF\u5F20\u7167\u7247\u53EA\u80FD\u63D2\u5165\u4E00\u6B21\u3002");
  if (hasCredential()) return notify("\u8BF7\u79FB\u9664\u7591\u4F3C GitHub \u4EE4\u724C\u3002");
  notify();
  const article = $("#reading article");
  article.className = kind.value;
  const meta = element2("div", (kind.value === "article" ? "\u6587\u7AE0" : "\u76F8\u518C") + "\u3000\xB7\u3000" + locations[scene.value] + "\u3000\xB7\u3000" + date.value.replaceAll("-", "."));
  meta.className = "by";
  article.replaceChildren(element2("h2", title.value.trim() || "\u672A\u547D\u540D\u624B\u8BB0"), meta);
  for (const block of blocks) article.append(typeof block === "number" ? photoImage(block) : element2("p", block));
  $("#reading").showModal();
  $("#reading").scrollTop = 0;
};
$("#reading").onclose = () => $("#reading article").replaceChildren();
function validate() {
  const blocks = paragraphs();
  if (hasCredential()) return "\u8BF7\u79FB\u9664\u7591\u4F3C GitHub \u4EE4\u724C\u3002";
  if (!title.value.trim()) {
    title.focus();
    return "\u8BF7\u8F93\u5165\u6807\u9898\u3002";
  }
  if (!blocks) return "\u8BF7\u68C0\u67E5\u6B63\u6587\u4E2D\u7684\u7167\u7247\u7F16\u53F7\uFF0C\u6BCF\u5F20\u7167\u7247\u53EA\u80FD\u63D2\u5165\u4E00\u6B21\u3002";
  if (kind.value === "article" && !blocks.some((item) => typeof item === "string")) {
    body.focus();
    return "\u8BF7\u586B\u5199\u6587\u7AE0\u6B63\u6587\u3002\u4EC5\u4E0A\u4F20\u7167\u7247\u53EF\u5207\u6362\u5230\u300C\u76F8\u518C\u300D\u3002";
  }
  if (kind.value === "album" && !photos.length) return "\u8BF7\u81F3\u5C11\u6DFB\u52A0\u4E00\u5F20\u7167\u7247\u3002";
}
async function commit(removing) {
  if (busy || locked() || removing && !previous) return;
  if (!removing) {
    const invalid = validate();
    if (invalid) return notify(invalid);
  }
  notify();
  const item = removing ? null : snapshot2();
  const heading2 = removing ? "\u64A4\u4E0B\u300C" + previous.title + "\u300D\uFF1F" : (previous ? "\u66F4\u65B0" : "\u516C\u5F00\u53D1\u5E03") + "\u8FD9" + (activeKind === "album" ? "\u672C\u76F8\u518C\uFF1F" : "\u7BC7\u6587\u7AE0\uFF1F");
  const details = removing ? "\u624B\u8BB0\u5C06\u4ECE\u535A\u5BA2\u64A4\u4E0B\uFF0C\u672C\u673A\u7684\u5BF9\u5E94\u8349\u7A3F\u4E5F\u4F1A\u5220\u9664\u3002GitHub \u63D0\u4EA4\u5386\u53F2\u4E2D\u4ECD\u4FDD\u7559\u539F\u6587\u548C\u7167\u7247\u3002" : "\u300C" + title.value.trim() + "\u300D\u5C06\u53D1\u5E03\u5230" + locations[scene.value] + "\uFF0C\u5171 " + photos.length + " \u5F20\u7167\u7247\u3002\n\u6240\u6709\u4EBA\u90FD\u53EF\u4EE5\u9605\u8BFB\u3002GitHub \u63D0\u4EA4\u5386\u53F2\u4F1A\u4FDD\u7559\u56FE\u6587\u3002";
  if (!await confirmAction(heading2, details, removing ? "\u786E\u8BA4\u64A4\u4E0B" : previous ? "\u516C\u5F00\u66F4\u65B0" : "\u516C\u5F00\u53D1\u5E03")) return;
  lock(true);
  try {
    await saveDraft();
    notify("\u6B63\u5728\u8FDE\u63A5 GitHub\u2026");
    const result = await publishEntry({ previous, entry: item, progress: notify });
    const cleared = await drafts((s) => s.delete(id), true).then(() => true, () => false);
    load();
    if (!cleared) notify("\u63D0\u4EA4\u6210\u529F\u3002\u672C\u673A\u8349\u7A3F\u672A\u80FD\u6E05\u9664\uFF0C\u8BF7\u52FF\u91CD\u590D\u53D1\u5E03\u3002");
    $("#receipt-title").textContent = removing ? "\u5DF2\u63D0\u4EA4\u64A4\u4E0B\u8BF7\u6C42" : "\u624B\u8BB0\u5DF2\u63D0\u4EA4";
    showReceipt(result, removing);
  } catch (error) {
    notify(error.message || "\u63D0\u4EA4\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u8BD5\u3002");
  } finally {
    lock(false);
  }
}
desk.onsubmit = (event) => {
  event.preventDefault();
  commit(false);
};
$("#remove").onclick = () => commit(true);
function showReceipt(result, removing) {
  const receipt = $("#receipt"), description = $("#receipt p"), link2 = $("#receipt a");
  const controller = new AbortController();
  receipt.addEventListener("close", () => controller.abort(), { once: true });
  description.textContent = "GitHub \u6B63\u5728\u66F4\u65B0\u7F51\u7AD9\u3002\u4F60\u53EF\u4EE5\u7EE7\u7EED\u5199\u4F5C\uFF0C\u4E5F\u53EF\u4EE5\u7559\u5728\u8FD9\u91CC\u7B49\u5F85\u66F4\u65B0\u5B8C\u6210\u3002";
  link2.href = "https://github.com/YunfeiLi7/yunfeili7.github.io/actions/workflows/pages.yml";
  link2.textContent = "\u53D1\u5E03\u8FDB\u5EA6 \u2197";
  receipt.showModal();
  let tries = 0;
  async function check2() {
    if (controller.signal.aborted) return;
    try {
      const response = await fetch("https://yunfeili7.github.io/content.json?v=" + result.sha + "-" + ++tries, {
        signal: controller.signal,
        cache: "no-store",
        credentials: "omit",
        redirect: "error"
      });
      const live = await response.json();
      if (controller.signal.aborted) return;
      if (response.ok && Array.isArray(live.entries) && JSON.stringify(live.entries.find((e) => e.id === result.id) ?? null) === JSON.stringify(result.expected)) {
        $("#receipt-title").textContent = removing ? "\u624B\u8BB0\u5DF2\u64A4\u4E0B" : "\u624B\u8BB0\u5DF2\u53D1\u5E03";
        description.textContent = removing ? "\u535A\u5BA2\u5DF2\u540C\u6B65\u3002GitHub \u63D0\u4EA4\u5386\u53F2\u4ECD\u4F1A\u4FDD\u7559\u56FE\u6587\u3002" : "\u535A\u5BA2\u5DF2\u7ECF\u66F4\u65B0\uFF0C\u53EF\u4EE5\u67E5\u770B\u8FD9\u7BC7\u624B\u8BB0\u4E86\u3002";
        link2.href = result.url;
        link2.textContent = removing ? "\u67E5\u770B\u535A\u5BA2" : "\u67E5\u770B\u624B\u8BB0";
        return;
      }
    } catch {
    }
    if (controller.signal.aborted) return;
    if (tries < 20) setTimeout(check2, 6e3);
    else description.textContent = "\u5DF2\u63D0\u4EA4\u5230 GitHub\uFF0C\u6682\u672A\u786E\u8BA4\u7F51\u9875\u66F4\u65B0\u3002\u8BF7\u67E5\u770B\u53D1\u5E03\u8FDB\u5EA6\uFF0C\u65E0\u9700\u91CD\u590D\u53D1\u5E03\u3002";
  }
  setTimeout(check2, 6e3);
}
async function start() {
  if (window.self !== window.top) throw Error("\u8BF7\u5728\u72EC\u7ACB\u7A97\u53E3\u6253\u5F00\u5199\u4F5C\u53F0\u3002");
  const content2 = await initPublishing({ onEdit: (entry2) => switchTo(entry2), onNew: (type) => switchTo(null, null, type) });
  const target = params.get("edit");
  const entry = target && content2.entries.find((item) => item.id === target);
  const draftID = params.get("draft");
  const draft = (draftID || target) && await drafts((s) => s.get(draftID || target)).catch(() => null);
  load(entry || null, draft || null, initialScene);
  if (target && !entry && !draft) notify("\u627E\u4E0D\u5230\u8FD9\u7BC7\u5DF2\u53D1\u5E03\u7684\u624B\u8BB0\uFF0C\u5DF2\u6253\u5F00\u7A7A\u767D\u7A3F\u3002\u8BF7\u5230\u300C\u624B\u8BB0\u7BA1\u7406\u300D\u5237\u65B0\u5217\u8868\u3002");
  else if (draftID && !draft) notify("\u6B64\u6D4F\u89C8\u5668\u4E2D\u672A\u627E\u5230\u5BF9\u5E94\u8349\u7A3F\u3002");
  lock(false);
}
start().catch((error) => {
  state.textContent = "\u5199\u4F5C\u53F0\u6682\u65F6\u65E0\u6CD5\u4F7F\u7528";
  notify(error.message || "\u8BF7\u5237\u65B0\u540E\u518D\u8BD5\u3002");
});
