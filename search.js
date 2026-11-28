(() => {
  const query = (new URLSearchParams(location.search).get("q") || "").trim().slice(0, 120);
  const formInput = document.getElementById("archive-search-query");
  const status = document.getElementById("search-status");
  const results = document.getElementById("search-results");
  formInput.value = query;

  const normalize = (value) => value.toLocaleLowerCase("da").normalize("NFKD")
    .replace(/\p{M}/gu, "").replaceAll("ø", "o").replaceAll("æ", "ae")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const phrase = normalize(query);
  if (!phrase) return;
  const terms = phrase.split(" ");
  const repeatedTerms = new Set(terms).size !== terms.length;
  const bodyParts = terms.filter((term) => ["pik", "rov", "nosser"].includes(term));
  const wordMatches = (word, term) => word === term || (term.length >= 3 && word.startsWith(term));
  const matches = (text) => {
    const normalized = normalize(text);
    if (repeatedTerms) return ` ${normalized} `.includes(` ${phrase} `);
    const words = normalized.split(" ");
    return terms.every((term) => words.some((word) => wordMatches(word, term)));
  };

  const publicPath = (value) => {
    if (!value) return "";
    const url = new URL(value, "https://dunst.dk/");
    return ["dunst.dk", "www.dunst.dk"].includes(url.hostname) ? url.pathname : "";
  };
  const route = (path) => path === performanceHomePath ? "index.html" : menuDestination(`https://dunst.dk${path}`);
  const archive = window.DUNST_ARCHIVE_DATA || {};
  const recommends = window.DUNST_RECOMMENDS;
  const pages = new Map();
  const ramonaFilm = orderedMenu.flatMap((section) => section.children)
    .find((item) => item.url && normalize(item.label) === "ramonas rejse");
  const ramonaFilmPath = publicPath(ramonaFilm.url);
  const isArticle = (path) => path === ramonaFilmPath ||
    /^\/dunst\/press\/\d{4}\/.+/.test(path) && !/^\/dunst\/press\/\d{4}\/index\.html$/.test(path) ||
    path.startsWith("/nyhedsbrev/gamle_nyheder/");
  const eventPath = /^\/dunst\/(02_parties|03_events|abroad|cafe|recommends|film|press)\/.+\//;
  const monthNames = ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"];
  const months = new Map(monthNames.map((name, index) => [name, index + 1]));
  for (const [name, month] of [["january", 1], ["february", 2], ["march", 3], ["may", 5], ["june", 6], ["july", 7], ["october", 10], ["augst", 8]]) {
    months.set(name, month);
  }

  const dateKey = (year, month, day) => {
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month && date.getUTCDate() === day
      ? date.toISOString().slice(0, 10) : "";
  };

  function archiveDate(path, lines) {
    for (const line of lines.slice(0, 3)) {
      const dated = line.toLocaleLowerCase("da").match(/(?:^|\s)(\d{1,2})\.?\s+(?:(?:[+–-]\s*)\d{1,2}\.?\s+)*([a-z]+)\.?[\s,–-]+((?:19|20)\d{2})\b/);
      if (dated && months.has(dated[2])) return dateKey(Number(dated[3]), months.get(dated[2]), Number(dated[1]));
      const numeric = line.match(/^\s*(\d{1,2})\s*[/.\-]\s*(\d{1,2})\s*[/.\-]\s*((?:19|20)\d{2})\b/);
      if (numeric) return dateKey(Number(numeric[3]), Number(numeric[2]), Number(numeric[1]));
    }
    const datedPath = path.match(/\/(\d{4}|\d{2})_(\d{2})_(\d{2})_[^/]+(?:\/|\.html$)/);
    if (!datedPath) return "";
    const year = Number(datedPath[1]);
    return dateKey(year < 100 ? year + 2000 : year, Number(datedPath[2]), Number(datedPath[3]));
  }

  function addPage(path, title) {
    if (!path || path.startsWith("/dunst/calendar/") || !title || pages.has(path)) return;
    const record = archive[path] || recommends.routes[path];
    const lines = (record?.main_lines || []).filter((line) => typeof line === "string" && line.trim());
    const datedPage = eventPath.test(path) || path.startsWith("/nyhedsbrev/");
    pages.set(path, {path, title, lines, gallery: record?.gallery || [], date: datedPage ? archiveDate(path, lines) : ""});
  }

  for (const section of orderedMenu) {
    const category = menuLabel(section.label);
    const sectionPath = publicPath(section.url);
    addPage(sectionPath, category);
    for (const item of section.children) {
      const path = publicPath(item.url);
      const title = /^\d/.test(item.label) && ["The press", "Newsletter"].includes(category)
        ? `${category} ${item.label}` : item.label;
      addPage(path, title);
    }
  }
  for (const item of recommends.items) addPage(item.path, item.label);
  for (const item of window.DUNST_PREVIEW_DATA.parties) {
    const page = pages.get(publicPath(item.url));
    if (page && item.date) page.date = dateKey(...item.date);
  }
  for (const [path, record] of Object.entries(archive)) {
    if (/^\/dunst\/(01_performere|02_parties|03_events|abroad|film|press|cafe|dj|kunst|musik|radio)\//.test(path)) {
      addPage(path, record.main_lines?.[0]);
    }
  }
  for (const guest of archive["/dunst/01_performere/guests/index.html"]?.gallery || []) {
    const name = guest.detail_lines?.[0];
    addPage(publicPath(guest.url), name === "Trine Syberg" ? "ZenRapKat" : name);
  }

  const eventsByFolder = new Map();
  for (const page of pages.values()) {
    if (!eventPath.test(page.path)) continue;
    const folder = page.path.slice(0, page.path.lastIndexOf("/") + 1);
    if (!eventsByFolder.has(folder) || page.path.endsWith("/index.html")) eventsByFolder.set(folder, page);
  }

  function eventForPath(path) {
    for (let slash = path.lastIndexOf("/"); slash > 0; slash = path.lastIndexOf("/", slash - 1)) {
      const event = eventsByFolder.get(path.slice(0, slash + 1));
      if (event) return event;
    }
    return null;
  }

  const resultKey = (page) => {
    const event = eventForPath(page.path) || page;
    const parentFolder = event.path.match(/^(.*\/)\d{1,2}\/[^/]+$/)?.[1];
    const overview = eventsByFolder.get(parentFolder);
    if (overview) return overview.date || overview.path;
    return event.date || event.path;
  };

  const textResultKey = (page) => isArticle(page.path) ? page.path : resultKey(page);
  const imagePath = (value) => new URL(value, location.href).pathname;
  const pageHasGalleryImage = (page, image) =>
    page?.gallery.some((item) => imagePath(item.image) === imagePath(image));

  const segmenter = new Intl.Segmenter("da", {granularity: "sentence"});

  function matchingSentence(lines) {
    for (const line of lines) {
      if (!matches(line)) continue;
      for (const {segment} of segmenter.segment(line)) {
        if (matches(segment)) return segment.trim();
      }
    }
    return "";
  }

  function shortenSentence(sentence) {
    const maxLength = 180;
    if (sentence.length <= maxLength) return sentence;
    const words = [...sentence.matchAll(/[\p{L}\p{M}\p{N}]+/gu)];
    const firstMatch = words.findIndex(([word]) => terms.some((term) => wordMatches(normalize(word), term)));
    const start = words[Math.max(0, firstMatch - 5)]?.index ?? 0;
    const stop = sentence.indexOf(" ", start + maxLength);
    if (stop < 0) return (start ? "… " : "") + sentence.slice(start);
    return (start ? "… " : "") + sentence.slice(start, stop).trimEnd() + " …";
  }

  function findPages() {
    const filmTitle = {key: ramonaFilmPath, label: menuLabel(ramonaFilm.label), href: menuDestination(ramonaFilm.url)};
    if (phrase === "ramonas rejse") return [filmTitle];
    if (["ramona", "ramona macho"].includes(phrase)) {
      const review = "/dunst/press/2003/03_02_01_ramona_pan/03_02_01_ramona.html";
      return [filmTitle, {key: review, label: "Ramona Unplugged II · Panbladet", href: route(review)}];
    }
    return [...pages.values()].flatMap((page) => {
      const title = normalize(page.title);
      const titleMatches = matches(page.title);
      const sentence = titleMatches ? page.title : matchingSentence(page.lines);
      if (!sentence) return [];
      const score = title === phrase ? 4 : titleMatches && title.startsWith(phrase) ? 3 : titleMatches ? 2 : 1;
      return [{key: textResultKey(page), title: page.title, score, label: shortenSentence(sentence), href: route(page.path)}];
    }).sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "da"));
  }

  async function loadJSON(file) {
    const response = await fetch(file);
    if (!response.ok) throw new Error(`Kunne ikke hente ${file}`);
    return response.json();
  }

  function findPhotos(photoData, captionData) {
    const bestPhotos = new Map();
    const addPhoto = ({event, image, caption, tags = []}, priority) => {
      const source = pages.get(event);
      if (!source || isArticle(source.path) || !/^\/(?:dunst|assets)\/.*\.(?:jpe?g|png|gif|webp)$/i.test(image) || !caption) return;
      if (/(?:^|[/_-])(?:flyer|logo|plakat|poster|grafik|video)/i.test(image)) return;
      if (bodyParts.length) {
        if (!bodyParts.every((part) => tags.some((tag) => normalize(tag) === part)) ||
            !matches([caption, source.title, ...tags].join(" "))) return;
      } else if (!matches(caption)) {
        return;
      }
      const normalizedCaption = normalize(caption);
      const score = priority + (normalizedCaption === phrase ? 6 : normalizedCaption.startsWith(`${phrase} `) ? 3 : 0);
      const page = eventForPath(source.path) || source;
      const key = resultKey(page);
      if (bestPhotos.get(key)?.score >= score) return;
      const target = new URL(route(source.path), location.href);
      if (target.pathname.endsWith("/archive.html")) target.searchParams.set("photo", imagePath(image));
      bestPhotos.set(key, {key, score, caption, image, date: page.date, eventTitle: page.title, eventHref: target.href});
    };
    for (const item of photoData) addPhoto(item, 30);
    for (const file of captionData) {
      for (const [key, caption] of Object.entries(file.captions || {})) {
        const [event, image] = key.split("|");
        if (image && typeof caption === "string" && caption.trim()) addPhoto({event, image, caption}, 20);
      }
    }
    if (!bodyParts.length) {
      for (const photos of Object.values(dunstReviewedProfilePhotos)) {
        for (const {event, image, alt} of photos) addPhoto({event, image, caption: alt}, 24);
      }
      for (const page of pages.values()) {
        const pageCopy = new Set([page.title, ...page.lines].map(normalize));
        for (const {image, url, alt, detail_lines: lines = []} of page.gallery) {
          const destination = publicPath(url);
          if (isArticle(page.path) || isArticle(destination)) continue;
          const event = [eventForPath(destination), eventForPath(image)]
            .find((owner) => pageHasGalleryImage(owner, image))?.path || page.path;
          const caption = [alt, ...lines.filter((line) => !pageCopy.has(normalize(line)))].filter(Boolean)
            .map((line) => line.split(/\b(?:photo|foto)(?:\s+by)?\s*:/i, 1)[0].trim())
            .find((line) => line && line.length <= 160 && !/\b(?:program|lineup|performances?)\s*:/i.test(line) && matches(line));
          if (caption) addPhoto({event, image, caption}, 10);
        }
      }
    }
    return [...bestPhotos.values()].sort((a, b) => b.score - a.score || b.date.localeCompare(a.date));
  }

  function renderGroup(title, hits, {photos = false, initial = hits.length, onExpand} = {}) {
    if (!hits.length) return;
    const heading = document.createElement("h2");
    const list = document.createElement("ul");
    list.className = photos ? "search-photo-grid" : "search-text-list";
    const more = document.createElement("button");
    more.type = "button";
    let visible = 0;
    function appendBatch(event) {
      let firstNewLink;
      const end = event ? visible + 24 : initial;
      for (const hit of hits.slice(visible, end)) {
        const row = document.createElement("li");
        const link = document.createElement("a");
        row.append(link);
        firstNewLink ||= link;
        if (photos) {
          link.className = "search-photo-image";
          link.href = hit.eventHref;
          const image = document.createElement("img");
          image.src = hit.image;
          image.alt = hit.caption;
          image.loading = "lazy";
          image.decoding = "async";
          link.append(image);
          const source = document.createElement("a");
          source.className = "search-photo-source";
          source.href = hit.eventHref;
          source.textContent = hit.eventTitle;
          row.append(source);
        } else {
          link.href = hit.href;
          link.textContent = hit.label;
        }
        list.append(row);
        visible++;
      }
      heading.textContent = visible ? `${title} (${visible})` : title;
      more.textContent = `${visible ? "Vis flere omtaler" : "Vis omtaler"} (${hits.length - visible})`;
      more.hidden = visible >= hits.length;
      if (event) {
        firstNewLink?.focus();
        onExpand?.(visible);
      }
    }
    more.addEventListener("click", appendBatch);
    appendBatch();
    results.append(heading, list, more);
  }

  async function search() {
    status.textContent = `Søger efter “${query}”…`;
    const files = await Promise.allSettled([
      loadJSON("search-photo-tags.json"), loadJSON("party-captions.json"), loadJSON("recommends-captions.json"),
    ]);
    const photos = phrase === "ramonas rejse" ? []
      : findPhotos(files[0].value || [], files.slice(1).map((file) => file.value || {}));
    const seen = new Set(photos.map(({key}) => key));
    const pageHits = findPages().filter(({key}) => {
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const initialText = Math.min(pageHits.length, photos.length ? Math.floor(photos.length / 9) : 24);
    function showResultCount(visibleText) {
      const total = visibleText + photos.length;
      status.textContent = total ? `${total === 1 ? "1 resultat" : `${total} resultater`} for “${query}”.` : `Ingen resultater for “${query}”.`;
      if (files.some((file) => file.status === "rejected")) {
        status.append(" Nogle billedoplysninger kunne ikke hentes.");
      } else if (bodyParts.length && !photos.length) {
        status.append(" Der er endnu ingen billedtræffere med det søgeord.");
      }
    }
    renderGroup("Billeder", photos, {photos: true});
    renderGroup("Tekstresultater", pageHits, {initial: initialText, onExpand: showResultCount});
    showResultCount(initialText);
  }
  search();
})();
