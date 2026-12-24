(() => {
  const $ = (q) => document.querySelector(q), page = $("#page"), nav = $("#navigation"), popup = $("#popup"), viewer = $("#viewer"), escape = (text) => String(text).replace(/[&<>"']/g, (s) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[s]), icon = (key) => `<svg aria-hidden="true"><use href="#${key}"/></svg>`, crops = { plaza: 45, sea: 65, coffee: 76, beach: 93, peaks: 49 }, heights = { forest: 900, plaza: 1800, sea: 960, peaks: 1910, walk: 945, street: 960, coffee: 1914, waves: 810, beach: 2160 }, framing = (url) => crops[url.split("/").pop().split(".")[0]] ?? 50;
  const portrait = "assets/portrait.jpg";
  let author, sample = [], ready = !1;
  let feedStatus = "正在读取手记…";
  const cors = (url) => url.startsWith("https://shanwai-content.shanwai-journal.workers.dev/v1/media/") ? 'crossorigin="anonymous"' : "", isSample = (r) => sample.includes(r);
  const guestView = () => !1, names = { home: "首页", articles: "文章", albums: "相册", about: "关于", archive: "归档" }, scenes = {
    mountain: { name: "山 · 探索", subject: "求学经历" },
    sea: { name: "海 · 自由", subject: "游玩记录" },
    moon: { name: "月 · 独处", subject: "个人思考" },
    stars: { name: "星 · 相遇", subject: "共同回忆" }
  }, controls = [...document.querySelectorAll("#scenes button")], cover = $("#cover"), shelf = $("#shelf"), reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let scene = "mountain", returnTo = null, shelfKind = null;
  const sceneFor = (r) => Object.hasOwn(scenes, r.scene) ? r.scene : r.kind === "album" ? "sea" : "mountain", kindName = (r) => r.kind === "album" ? "相册" : "文章", formatted = (r) => r.date.replaceAll("-", "."), meta = (r) => `<div class="meta"><span>${kindName(r)}</span>${route === "home" ? "" : "<i></i>" + scenes[sceneFor(r)].name}<i></i><time datetime="${r.date}">${formatted(r)}</time>${isSample(r) ? "<i></i>示例" : ""}</div>`;
  let records = sample, layout = "grid", route = "", prevList = "home";
  const link = (r) => "#post/" + r.id, mediaLine = /^\s*\[\[(?:照片|视频)([1-9]\d*)\]\]\s*$/, videoTypes = ["video/mp4", "video/quicktime", "video/webm"], isVideo = (r, i) => videoTypes.includes(r.mediaTypes?.[i]), playIcon = '<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path fill="currentColor" stroke="none" d="M9.5 7.5v9L17 12z"/></svg>';
  function authorLink(record) {
    const pen = $("#author-link"), editing = record && !isSample(record);
    pen.hidden = route === "home" && scene === "stars";
    const selected = scene === "stars" ? "mountain" : scene, kind = record?.kind || (route === "albums" ? "album" : route === "home" ? shelfKind : null) || "article";
    pen.href = "./write.html?v=d4976ed220fc&scene=" + selected + "&kind=" + kind + (editing ? "&edit=" + encodeURIComponent(record.id) : ""), pen.title = editing ? "站主编辑" : "站主写作", pen.setAttribute("aria-label", pen.title);
  }
  function theme(key, constellation, hip) {
    scene = key, authorLink(), document.body.dataset.scene = key, controls.forEach((button) => button.setAttribute("aria-pressed", button.dataset.scene === key)), key === "stars" ? window.StarMap.show({ lightbox, constellation, hip }) : (window.StarMap?.hide(), window.Landscape?.setScene(Object.keys(scenes).indexOf(key)));
  }
  let view = "cover", aimingIn = !1, wheelUntil = 0, lastListWheel = -1e3, listPosition = 0, gesture;
  function setView(next) {
    view = next, document.body.dataset.view = next, cover.inert = route === "home" && next !== "cover", shelf.inert = route === "home" && next !== "collection";
  }
  function settle(open, focus = !1) {
    aimingIn = open, setView(open ? "collection" : "cover"), route === "home" && location.hash === "#home" && history.replaceState(open ? { readingScene: scene } : null, ""), window.Landscape?.rest(open), open || (shelf.scrollTop = 0), focus && (open ? $(".entry") || $("#createFirst") || $("#backTop") : $('#scenes [aria-pressed="true"]'))?.focus({ preventScroll: !0 });
  }
  function travel(open, origin, focus = !1) {
    if (route !== "home" || scene === "stars" || open === aimingIn || document.querySelector("dialog[open]")) return;
    const continuing = view === "flying";
    if (aimingIn = open, !continuing && open && (shelf.scrollTop = 0), !window.Landscape || reduced.matches) {
      settle(open, focus);
      return;
    }
    setView("flying"), window.Landscape.fly(open, origin, shelf, () => {
      wheelUntil = performance.now() + 160, settle(open, focus);
    });
  }
  $("#enter").onclick = (e) => travel(!0, null, e.detail === 0);
  for (const button of controls) button.onclick = (e) => {
    if (!(route !== "home" || view !== "cover")) {
      if (button.dataset.scene === scene) {
        scene === "stars" ? window.StarMap.reset() : travel(!0, null, e.detail === 0);
        return;
      }
      shelfKind = null, theme(button.dataset.scene), history.replaceState(null, "", "#home/" + scene), feed();
    }
  };
  document.addEventListener("wheel", (e) => {
    if (route !== "home" || scene === "stars" || e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY || document.querySelector("dialog[open]")) return;
    const forward = e.deltaY < 0, now = performance.now();
    if (view === "collection" && now >= wheelUntil && shelf.contains(e.target) && (forward || shelf.scrollTop + shelf.clientHeight < shelf.scrollHeight - 1)) {
      forward || (lastListWheel = now);
      return;
    }
    if (e.cancelable && e.preventDefault(), !(view !== "flying" && now < wheelUntil)) {
      if (!forward && view === "collection" && now - lastListWheel < 110) {
        lastListWheel = now;
        return;
      }
      !e.deltaMode && Math.abs(e.deltaY) < 2 || travel(forward, { x: e.clientX, y: e.clientY });
    }
  }, { passive: !1 });
  const main = $("#main");
  main.addEventListener("touchstart", (e) => {
    if (gesture = null, route !== "home" || scene === "stars" || e.touches.length !== 1 || view === "flying" || view === "collection" && shelf.scrollTop > 1) return;
    const t = e.touches[0];
    gesture = { x: t.clientX, y: t.clientY, open: view === "cover" };
  }, { passive: !0 });
  main.addEventListener("touchmove", (e) => {
    if (e.touches.length !== 1 && (gesture = null), !gesture) return;
    const t = e.touches[0], dy = gesture.y - t.clientY;
    if (!(Math.abs(dy) < 12)) {
      if (gesture.open !== dy > 0 || Math.abs(gesture.x - t.clientX) > Math.abs(dy)) {
        gesture = null;
        return;
      }
      e.cancelable && e.preventDefault(), Math.abs(dy) > 42 && (travel(gesture.open, gesture), gesture = null);
    }
  }, { passive: !1 });
  for (const action of ["touchcancel", "touchend"]) main.addEventListener(action, () => {
    gesture = null;
  });
  document.addEventListener("keydown", (e) => {
    if (route !== "home" || scene === "stars" || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || document.querySelector("dialog[open]")) return;
    const enter = ["ArrowDown", "PageDown"].includes(e.key) || e.key === " " && !e.target.closest("a,button,input"), exit = e.key === "Escape" || ["ArrowUp", "PageUp"].includes(e.key) && shelf.scrollTop <= 1;
    (enter && view !== "collection" || exit && view !== "cover") && (e.preventDefault(), travel(enter, null, !0));
  });
  document.querySelectorAll('a[href="#home"]').forEach((a) => a.addEventListener("click", (e) => {
    if (route === "home") {
      if (e.preventDefault(), scene === "stars") {
        location.hash = "home";
        return;
      }
      travel(!1, null, e.detail === 0);
    }
  }));
  function card(r) {
    const image = r.photos[0], intro = r.body.split(`
`).find((line) => line.trim() && !mediaLine.test(line)) || "", videos = r.photos.filter((_, i) => isVideo(r, i)).length, photos = r.photos.length - videos;
    let count = "";
    (videos || r.kind === "album") && (count = `<span class="stack" role="img" aria-label="${[photos && photos + " 张照片", videos && videos + " 段视频"].filter(Boolean).join(" ")}">${photos ? icon("images") + photos : ""}${videos ? playIcon + videos : ""}</span>`);
    const cover2 = isVideo(r, 0) ? `<div class="video-cover" aria-hidden="true">${playIcon}</div>` : image ? `<img ${cors(image)} src="${escape(image)}" style="object-position:50% ${framing(image)}%" alt="" loading="lazy">` : `<div class="sheet" aria-hidden="true"><span>${escape(r.title)}</span></div>`;
    return `<a href="${link(r)}" class="entry"><div class="thumb">
      ${cover2}${count}
      </div><div>${meta(r)}<h3>${escape(r.title)}</h3><p>${escape(intro)}</p></div></a>`;
  }
  function noEntries(kind) {
    return feedStatus ? '<div class="blank" role="status"><p>' + feedStatus + "</p></div>" : `<div class="blank"><p>还没有${kind === "article" ? "文章" : kind === "album" ? "相册" : "记录"}。</p></div>`;
  }
  function feed() {
    const home = route === "home";
    if (home && scene === "stars") {
      page.replaceChildren();
      return;
    }
    const group = home ? records.filter((r) => sceneFor(r) === scene) : records;
    let picker = "";
    if (home) {
      $("#scroll-label").textContent = scenes[scene].subject + (group.length ? " · " + group.length + " 则" : "");
      {
        const albums = group.filter((r) => r.kind === "album").length, articles = group.length - albums;
        shelfKind ??= albums && !articles ? "album" : "article", picker = '<div class="shelf-kinds" role="group" aria-label="手记类型">' + [["article", "文章", articles], ["album", "相册", albums]].map(
          ([key, label, count]) => `<button data-kind="${key}" aria-pressed="${key === shelfKind}">${label}<small>${count}</small></button>`
        ).join("") + "</div>", authorLink();
      }
    }
    const kind = home ? shelfKind : route === "articles" ? "article" : "album", selected = kind ? group.filter((r) => r.kind === kind) : group;
    if (page.innerHTML = `<div class="heading"><h2>${home ? scenes[scene].name : names[route]}</h2>
      ${picker}
      ${home ? '<button id="backTop">返回风景' + icon("prev") + "</button>" : ""}
      <div class="layouts" role="group" aria-label="排列方式" ${selected.length ? "" : "hidden"}>
        <button data-layout="grid" aria-label="网格视图" title="网格视图">${icon("grid")}</button>
        <button data-layout="rows" aria-label="列表视图" title="列表视图">${icon("rows")}</button>
      </div></div>
      ${selected.length ? `<div class="entries">${selected.map(card).join("")}</div>` : noEntries(kind)}`, home && ($("#backTop").onclick = (e) => travel(!1, null, e.detail === 0)), picker) for (const tab of page.querySelectorAll(".shelf-kinds button"))
      tab.onclick = () => {
        shelfKind !== tab.dataset.kind && (shelfKind = tab.dataset.kind, feed(), shelf.scrollTop = 0, $('.shelf-kinds [aria-pressed="true"]').focus({ preventScroll: !0 }));
      };
    if (!selected.length) return;
    function update() {
      $(".entries").classList.toggle("rows", layout === "rows");
      for (const b of document.querySelectorAll("[data-layout]"))
        b.setAttribute("aria-pressed", b.dataset.layout === layout), b.onclick = () => {
          layout = b.dataset.layout, update();
        };
    }
    update();
  }
  const listItem = (r) => `<a class="result" href="${link(r)}"><time>${formatted(r)}</time><strong>${escape(r.title)}</strong><span>${kindName(r)}</span></a>`;
  function archive() {
    let year = "";
    page.innerHTML = '<section class="narrow"><h1>归档</h1>' + (records.length ? "" : noEntries()) + records.map((r) => {
      let section = "";
      return year !== r.date.slice(0, 4) && (year = r.date.slice(0, 4), section = `<h2 class="year">${year}</h2>`), section + listItem(r);
    }).join("") + "</section>";
  }
  function about() {
    const [video, science, multi] = author.research.map(escape);
    page.innerHTML = `<article class="profile">
      <div class="portrait"><img src="${portrait}" width="234" height="293" alt="${escape(author.name)}的肖像"></div>
      <div class="profile-text"><h1>${escape(author.name)} <em lang="en">${escape(author.englishName)}</em></h1>
        <p class="study">${escape(author.university)}<i></i>${escape(author.stage)}</p>
        <div class="profile-intro">
          <p>我的研究方向是${video}、${multi}和 <span lang="en">${science}</span>。</p>
          <p>课余时间，我喜欢${author.interests.map(escape).join("和")}。</p>
        </div>
        <div class="profile-links"><a href="#articles">我的文章</a><a href="#albums">我的相册</a></div>
      </div>
    </article>`;
  }
  function pauseVideos(except) {
    for (const video of page.querySelectorAll("video"))
      video !== except && !video.paused && video.pause();
  }
  page.addEventListener("play", (event) => pauseVideos(event.target), !0);
  window.addEventListener("pagehide", () => pauseVideos());
  function post(r) {
    const isAlbum = r.kind === "album", photos = [], media = r.photos.map((url, i) => {
      if (isVideo(r, i))
        return `<figure class="full-video"><video ${cors(url)} src="${escape(url)}" controls playsinline preload="metadata" aria-label="${escape(r.title)} · 视频 ${i + 1}"></video>
          <a class="underlined" href="${escape(url)}" target="_blank" rel="noreferrer" hidden>视频无法播放，打开原文件</a></figure>`;
      const index = photos.push(url) - 1, h = heights[url.split("/").pop().split(".")[0]], dimensions = h ? `width="1440" height="${h}"` : "";
      return `<button class="full-photo" data-id="${index}" aria-label="放大第 ${index + 1} 张照片"><img ${cors(url)} src="${escape(url)}" ${dimensions} alt="${escape(r.title)} · ${index + 1}" loading="${i ? "lazy" : "eager"}"></button>`;
    }), prose = r.body.split(/\n+/).filter(Boolean).map((line) => {
      const marker = line.match(mediaLine);
      if (marker && media[Number(marker[1]) - 1]) {
        const index = Number(marker[1]) - 1, item = media[index];
        return media[index] = "", item;
      }
      return "<p>" + escape(line) + "</p>";
    }).join("");
    page.innerHTML = `<article class="narrow ${isAlbum ? "photo-essay" : ""}">
      <div class="article-bar"><a href="#${prevList === "home" ? "home/" + scene : prevList}">${icon("prev")}${prevList === "home" ? scenes[scene].name : names[prevList]}</a></div>
      <h1>${escape(r.title)}</h1>${meta(r)}
      ${isAlbum ? "" : media.shift() || ""}
      <div class="prose">${prose}</div>
      <div class="photos">${media.join("")}</div>
      ${isSample(r) ? '<aside class="note">示例手记 · <button class="underlined" id="credit">摄影署名</button></aside>' : ""}
      </article>`, $("#credit") && ($("#credit").onclick = () => credits(r)), page.querySelectorAll("[data-id]").forEach((b) => b.onclick = () => lightbox({ photos, title: r.title }, Number(b.dataset.id))), page.querySelectorAll("video").forEach((video) => {
      video.onerror = () => {
        video.hidden = !0, video.nextElementSibling.hidden = !1;
      };
    });
  }
  function menu(open) {
    nav.classList.toggle("open", open), $("#menuButton").setAttribute("aria-expanded", open), $("#menuButton").innerHTML = icon(open ? "close" : "menu");
  }
  $("#menuButton").onclick = () => menu(!nav.classList.contains("open"));
  document.addEventListener("click", (e) => {
    !e.target.closest("#menuButton") && nav.classList.contains("open") && menu(!1);
  });
  document.addEventListener("keydown", (e) => {
    e.key === "Escape" && menu(!1);
  });
  function render(checking = !1) {
    pauseVideos(), popup.open && popup.close(), viewer.open && viewer.close();
    const [part, id, constellation, hip] = location.hash.slice(1).split("/"), record = !checking && part === "post" && records.find((r) => r.id === id), previous = route, keepOpen = previous === "home" && view === "collection";
    keepOpen && (listPosition = shelf.scrollTop), route = guestView() ? "guest" : record ? "post" : Object.hasOwn(names, part) ? part : "home", part === "post" && !record && (route = "missing");
    const guest = route === "guest", home = route === "home", restore = home && previous === "post" && prevList === "home" && (id || !part || history.state?.readingScene) && returnTo;
    ["home", "articles", "albums", "archive"].includes(route) && (prevList = route), home && Object.hasOwn(scenes, id) && (scene = id), (guest || scene === "stars" && id !== "stars") && (scene = "mountain"), home && !keepOpen && (shelfKind = restore && sceneFor(restore) === scene ? restore.kind : null), record && !guest ? (scene = sceneFor(record), returnTo = record) : returnTo = null, document.body.classList.toggle("home", home), $(".cover-foot").hidden = !home, settle(!1), wheelUntil = 0, home || guest ? theme(scene, constellation, hip) : window.StarMap?.hide(), home || authorLink(record), document.body.classList.toggle("guest", guest), document.body.classList.remove("starting"), nav.hidden = $(".tools").hidden = $("#footer").hidden = guest, page.hidden = guest, $("#byline").hidden = guest, guest ? $("#byline").replaceChildren() : $("#byline").hasChildNodes() || ($("#byline").innerHTML = `<img src="${portrait}" width="48" height="48" alt="">
        <span><strong>${escape(author.name)}</strong><span>${escape(author.university)} · ${escape(author.stage)}</span></span>`), $("#cover").hidden = route !== "home" && !guest, $("#page").classList.toggle("inner", route !== "home" && !guest);
    for (const a of nav.children)
      a.hash === "#" + (record ? record.kind === "album" ? "albums" : "articles" : route) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
    if (document.title = route === "home" || guest || route === "missing" ? "山外手记" : (record?.title || names[route]) + " · 山外手记", record ? post(record) : route === "missing" ? page.innerHTML = '<section class="narrow"><div class="article-bar"><a href="#home">' + icon("prev") + "返回首页</a></div><p>" + (checking ? "正在读取手记…" : feedStatus || "这篇手记暂时无法查看。") + "</p></section>" : route === "archive" ? archive() : route === "about" ? about() : feed(), window.scrollTo(0, 0), home && scene !== "stars" && (keepOpen || restore && sceneFor(restore) === scene) && (settle(!0), shelf.scrollTop = listPosition, restore)) {
      const card2 = [...page.querySelectorAll(".entry")].find((a) => a.hash === link(restore));
      if (card2) {
        const bounds = card2.getBoundingClientRect(), region = shelf.getBoundingClientRect();
        (bounds.top < region.top || bounds.top >= region.bottom) && (shelf.scrollTop += bounds.top - region.top - 24);
      }
    }
  }
  $("#find").onclick = () => search();
  window.addEventListener("hashchange", () => {
    if (ready) {
      if (location.hash.startsWith("#post/post-")) {
        const target = location.hash;
        render(!0), loadPublic().then(() => {
          location.hash === target && route === "missing" && render();
        });
        return;
      }
      render();
    }
  });
  const creditsByFile = {
    forest: ["Luca Bravo", "1ityuURfcQQ"],
    plaza: ["Hongmei Zhao", "UMftJn4b9yM"],
    sea: ["raymond revaldi", "QA6z7PtEeig"],
    peaks: ["Ulad Sipaila", "a62mVbQgD6w"],
    walk: ["xiaokang Zhang", "0iQVFeCfb9Q"],
    street: ["Alexandre Valdivia", "xEITzp6B0u8"],
    coffee: ["Inka Kapturewska", "YcbkFEPdOJ0"],
    waves: ["@felirbe", "xmJVdvt2m6I"],
    beach: ["Sinuhe Alejandro Gomez Hernandez", "fjOG-WyN3BU"]
  };
  function showPanel(title, content) {
    pauseVideos(), popup.innerHTML = `<header class="panel-head"><h2 id="panel-title">${title}</h2>
      <button class="icon-button" data-dismiss aria-label="关闭">${icon("close")}</button></header>
      ${content}`, popup.querySelector("[data-dismiss]").onclick = () => popup.close(), popup.open || popup.showModal(), popup.scrollTop = 0;
  }
  popup.addEventListener("click", (e) => {
    if (e.target.closest("a") && popup.close(), e.target === popup) {
      const b = popup.getBoundingClientRect();
      (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) && popup.close();
    }
  });
  function credits(record) {
    const pictures = record.photos;
    showPanel("摄影署名", '<p class="fine">图片来自 Unsplash，点击摄影师姓名可查看作品原页。</p>' + pictures.map((url) => {
      const [author2, id] = creditsByFile[url.split("/").pop().split(".")[0]];
      return `<a class="credit" href="https://unsplash.com/photos/${id}" target="_blank" rel="noreferrer"><img alt="" src="${url}">${author2}</a>`;
    }).join(""));
  }
  function search() {
    showPanel("搜索", `<label class="lookup">${icon("search")}<input autofocus type="search" placeholder="搜索标题、正文或日期" aria-label="搜索标题、正文或日期"></label>
      <section id="matches" aria-live="polite"></section>`);
    const field = popup.querySelector("input");
    field.oninput = () => {
      const word = field.value.trim().toLowerCase(), found = records.filter((r) => [r.title, r.body, r.date, formatted(r), kindName(r), scenes[sceneFor(r)].name].join(" ").toLowerCase().includes(word));
      $("#matches").innerHTML = found.length ? found.map(listItem).join("") : '<p class="fine empty">没有匹配的记录，试试另一个词。</p>';
    }, field.onkeydown = (e) => {
      e.key === "Enter" && !e.isComposing && $("#matches a")?.click();
    }, field.oninput();
  }
  function lightbox(record, index) {
    pauseVideos();
    const { photos, title } = record, multiple = photos.length > 1;
    viewer.innerHTML = `<button id="closePhoto" class="icon-button" aria-label="关闭照片">${icon("close")}</button>
      <img class="enlarged color" alt="">
      ${multiple ? `<button class="icon-button" id="previous" aria-label="上一张">${icon("prev")}</button>
      <button class="icon-button" id="following" aria-label="下一张">${icon("next")}</button>` : ""}
      <div class="photo-meta"><span aria-live="polite" id="counter"></span>
      <button class="underlined" id="color">查看黑白</button></div>`;
    function go(delta) {
      index = (index + delta + photos.length) % photos.length, $(".enlarged").src = photos[index], $(".enlarged").alt = title + " · " + (index + 1), $("#counter").textContent = title + (multiple ? "　" + (index + 1) + " / " + photos.length : "");
    }
    go(0), $("#color").onclick = (e) => {
      const color = $(".enlarged").classList.toggle("color");
      e.target.textContent = color ? "查看黑白" : "查看原色";
    }, $("#closePhoto").onclick = () => viewer.close(), viewer.onclick = (e) => {
      e.target === viewer && viewer.close();
    }, multiple && ($("#previous").onclick = () => go(-1), $("#following").onclick = () => go(1)), viewer.onkeydown = (e) => {
      e.key === "ArrowLeft" && go(-1), e.key === "ArrowRight" && go(1);
    };
    let from;
    viewer.ontouchstart = (e) => {
      from = e.touches[0].clientX;
    }, viewer.ontouchend = (e) => {
      const delta = e.changedTouches[0].clientX - from;
      Math.abs(delta) > 60 && go(delta < 0 ? 1 : -1);
    }, viewer.showModal();
  }
  let demos = [], lastFeed, pendingFeed;
  async function loadPublic() {
    if (pendingFeed) return pendingFeed;
    pendingFeed = (async () => {
      let next;
      try {
        const response = await fetch("https://shanwai-content.shanwai-journal.workers.dev/v1/feed", {
          cache: "no-store",
          credentials: "omit",
          redirect: "error",
          signal: AbortSignal.timeout(12e3)
        });
        if (!response.ok) throw Error();
        const data = await response.json(), uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, entries = data.entries.map((entry) => {
          if (entry.visibility !== "public" || !entry.id.startsWith("post-") || !uuid.test(entry.id.slice(5)) || !["article", "album"].includes(entry.kind) || !["mountain", "sea", "moon"].includes(entry.scene) || !/^\d{4}-\d\d-\d\d$/.test(entry.date) || typeof entry.title != "string" || typeof entry.body != "string" || entry.photoVisibility !== void 0 || !Array.isArray(entry.photos) || !entry.photos.every((id) => typeof id == "string" && uuid.test(id)) || entry.mediaTypes !== void 0 && (!Array.isArray(entry.mediaTypes) || entry.mediaTypes.length !== entry.photos.length || !entry.mediaTypes.every((type) => type === "image/jpeg" || videoTypes.includes(type)))) throw Error();
          return { ...entry, photos: entry.photos.map((id) => "https://shanwai-content.shanwai-journal.workers.dev/v1/media/" + id) };
        });
        if (next = JSON.stringify(data), next === lastFeed) return;
        sample = data.showSamples === !0 ? demos : [], records = [...entries, ...sample].sort((a, b) => b.date.localeCompare(a.date));
      } catch {
        records = [], sample = [];
      }
      route === "home" && feedStatus && view === "cover" && (shelfKind = null), lastFeed = next, feedStatus = next ? "" : "暂时无法读取手记，请刷新重试。", popup.open && $("#matches") && popup.querySelector("input").oninput(), !(route === "home" && scene === "stars" || route === "about") && (route === "home" || route === "articles" || route === "albums" ? feed() : route === "archive" ? archive() : (viewer.open && viewer.close(), viewer.replaceChildren(), render()));
    })();
    try {
      await pendingFeed;
    } finally {
      pendingFeed = null;
    }
  }
  fetch("./content.json", { credentials: "omit", cache: "no-cache" }).then((response) => {
    if (!response.ok) throw Error("content.json");
    return response.json();
  }).then((data) => {
    author = data.author, demos = data.samples, ready = !0, render(), loadPublic(), window.addEventListener("pageshow", (e) => {
      e.persisted && loadPublic();
    }), document.addEventListener("visibilitychange", () => {
      document.hidden ? pauseVideos() : loadPublic();
    });
  }).catch(() => {
    document.body.classList.remove("starting"), $("#scenes").hidden = !0, $("#book-title").insertAdjacentHTML("afterend", "<p>手记暂时无法加载，请刷新重试。</p>");
  });
})();
