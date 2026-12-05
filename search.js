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
  const isPressArticle = (path) => /^\/dunst\/press\/\d{4}\/(?!index\.html$).+/.test(path);
  const isArticle = (path) => path === ramonaFilmPath || isPressArticle(path) ||
    path.startsWith("/nyhedsbrev/gamle_nyheder/");
  const eventPath = /^\/dunst\/(02_parties|03_events|abroad|cafe|recommends|film|press|kunst|musik)\/.+\//;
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

  function addPage(path, title, date) {
    if (!path || path.startsWith("/dunst/calendar/") || !title || pages.has(path)) return;
    const record = archive[path] || recommends.routes[path];
    const lines = (record?.main_lines || []).filter((line) => typeof line === "string" && line.trim());
    const datedPage = eventPath.test(path) || path.startsWith("/nyhedsbrev/");
    pages.set(path, {path, title, lines, gallery: record?.gallery || [], date: date || (datedPage ? archiveDate(path, lines) : "")});
  }

  const performerProfiles = new Map();
  for (const section of orderedMenu) {
    const category = menuLabel(section.label);
    const sectionPath = publicPath(section.url);
    addPage(sectionPath, category);
    for (const item of section.children) {
      const path = publicPath(item.url);
      const title = /^\d/.test(item.label) && ["The press", "Newsletter"].includes(category)
        ? `${category} ${item.label}` : item.label;
      addPage(path, title);
      if (sectionPath === performanceHomePath && /^\/dunst\/01_performere\/\d+_/.test(path)) {
        performerProfiles.set(path, title);
      }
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
    if (!name) continue;
    const path = publicPath(guest.url);
    performerProfiles.set(path, name);
    addPage(path, name === "Trine Syberg" ? "ZenRapKat" : name);
  }

  // These pieces were checked against the archive. The artist is a subject of the
  // article, interview or review, rather than a name in a byline, lineup or caption.
  const personArticles = [
    ["Alexis", "Så kan I godt tage pocketkameraet frem · Panbladet", "/dunst/press/2004/04_09_01_alexis/04_09_01_alexis.html"],
    ["Dennis Agerblad", "At lære sin rolle · Panbladet", "/dunst/press/2003/03_04_01_straight_dennis/03_04_01_straight_dennis.html"],
    ["Dennis Agerblad", "Interview om straight acting · P1", "/dunst/press/2003/03_04_26_p1_/03_04_26_p1.html"],
    ["Di-Laila", "Di-Lailas Music Award", "/dunst/press/2003/03_03_01_free/03_free.html"],
    ["Djuna Barnes", "Ama’r pigen der fandt sin hylde · Panbladet", "/dunst/press/2004/04_05_01_djuna_pan/04_05_01_djuna.html"],
    ["Djuna Barnes", "Djuna Barnes · Dansk DJ", "/dunst/press/2003/03_05_04_dk_radio/djuna_barnes_dk_radio.html"],
    ["Djuna Barnes", "Det hemmelige selskab · uddrag om Djuna Barnes", "/dunst/press/2004/04_03_01_dj_djuna/04_03_01_dj_djuna.html"],
    ["Hairwerk", "Nyt hår – ja tak! · Panbladet", "/dunst/press/2005/05_05_01_pan/hairwerk_pan.html"],
    ["Hairwerk", "Styling: Salami-make-up · Citadel", "/dunst/press/2004/04_02_01_citadel_mode/04_02_01_citadel_mode.html"],
    ["DJ Ipek", "Flydende grænser · Panbladet", "/dunst/press/2005/05_06_01_pan_habibi/pan_habibi.html"],
    ["Knud Vesterskov", "Kong Knud holdte hof", "/dunst/press/2002/02_11_01_filmhuset/02_11_01_filmhuset.html"],
    ["Knud Vesterskov", "Kritikeren: Husk skyggesiden · Berlingske", "/dunst/press/2003/03_08_15_knud_berlingske/03_08_15_knud_berlingske.html"],
    ["Lene Leth Lebbe", "En spiselig lebbe · Panbladet", "/dunst/press/2005/05_02_01_lene_pan/lene_pan.html"],
    ["Miss Fish", "Betragtninger fra en følsom fisk · Panbladet", "/dunst/press/2003/03_04_01_straight_fish/03_04_01_straight_fish.html"],
    ["Puta", "Indlæringsvanskeligheder · Panbladet", "/dunst/press/2004/04_puta_pan/04_puta_pan.html"],
    ["Ramona Macho", "Ramona Unplugged II · Panbladet", "/dunst/press/2003/03_02_01_ramona_pan/03_02_01_ramona.html"],
    ["Stimulundia", "Trash Transer i dræberstilletter · Citadel", "/dunst/press/2003/03_09_01_citadel/03_09_01_citadel.html"],
    ["Tove Hansen", "Dragende damer · portræt af Tove Hansen", "/dunst/press/2006/06_02_01_tove_hansen/06_02_01_panbladet.html"],
    ["Zanne Bizze", "Kvindesmæk", "/dunst/press/2003/03_03_01_kvindesmaek/03_03_01_kvindesmaek.html"],
    ["Zanne Bizze", "Fuck parforholdet · Panbladet", "/dunst/press/2003/03_03_01_zanne/03_03_01_zanne.html"],
  ];
  const personAliases = {
    "Alexis": ["Alexis Dragby"],
    "Delores Düshess LaCour": ["Delores Lakua Düshess", "Delores Düchess Lacour", "Delores Düchess La Cour", "Delores Düchess Lakoua", "Delores Duchess Lakua", "Delores LaCur", "Delores Düshess La Cour"],
    "Dennis Agerblad": ["Agerblad"],
    "Di-Laila": ["Dilaila", "Di-Laila Delish"],
    "Djuna Barnes": ["Maria Gerhardt", "Maria Gerhard"],
    "DJ Ipek": ["Ipek"],
    "Grr-it": ["Gritt", "Grrr-it", "Gritt Uldahl", "Gritt Uldall-Jessen", "Gritt Uldal-Jessen"],
    "Guxina Blasfemica": ["Guxi"],
    "Hairwerk": ["Hairværk", "Tammy Holestream", "Tammy Wholestream", "Tommy Holbech"],
    "Johnny Warehouse": ["Warehouse", "Johnny Warehous"],
    "Knud Vesterskov": ["Vesterskov"],
    "Lene Leth Lebbe": ["Leth Lebbe", "Lebbe"],
    "Miss Fish": ["Fish", "Jørgen Callesen"],
    "O.T.B.": ["OTB"],
    "Ramona Macho": ["Bo Hagen Clausen"],
    "The Thom": ["Thom"],
    "Tina Trasch": ["Tina Trash"],
    "Trine Syberg": ["ZenRapKat"],
    "Ulle Dulle": ["Ulle Dulle La Pepe"],
    "Udart": ["Vibeke", "Udart VJ", "VJ Udart"],
  };
  const performerPaths = new Map([...performerProfiles].map(([path, name]) => [name, path]));
  const personNames = new Set([...performerPaths.keys(), ...djProfiles.keys(), ...personArticles.map(([name]) => name)]);
  const djQuery = phrase.startsWith("dj ") ? phrase.slice(3) : "";
  const commonNamePrefixes = new Set(["the", "miss", "dj", "sode"]);
  const matchesName = (value, term = phrase) => {
    const name = normalize(value);
    return name === term ||
      (!commonNamePrefixes.has(term) && name.startsWith(`${term} `));
  };
  const matchedPeople = [...personNames].filter((name) => {
    const names = [name, ...(personAliases[name] || [])];
    return names.some((candidate) => matchesName(candidate)) ||
      (djQuery && djProfiles.has(name) && names.some((candidate) => matchesName(candidate, djQuery)));
  });
  const searchedPeople = new Set(matchedPeople.map(normalize));
  const searchesHairwerk = searchedPeople.has("hairwerk");
  const photoNames = [...new Set(matchedPeople.flatMap((name) => {
    const first = normalize(name).split(" ")[0];
    const uniqueFirst = !commonNamePrefixes.has(first) &&
      ![...personNames].some((other) => other !== name && normalize(other).split(" ")[0] === first);
    return [name, ...(personAliases[name] || []), ...(uniqueFirst ? [first] : [])].map(normalize);
  }))];
  const captionHasName = (caption) => {
    if (!searchedPeople.size) return matches(caption);
    const words = ` ${normalize(caption)} `;
    return photoNames.some((name) => words.includes(` ${name} `));
  };

  // Legacy gallery descriptions can be shared event copy. Only a list of named
  // subjects (or an explicit "på billedet" credit) identifies people in the photo.
  const exactPhotoSubjects = new Set(photoNames);
  function captionIdentifiesPeople(caption) {
    if (!searchedPeople.size) return matches(caption);
    if (/^(?:på billedet (?:ses|ser man)|(?:in the (?:photo|picture)|pictured)\s*:?)/i.test(caption)) return captionHasName(caption);
    const subjects = caption.split(/\s*(?:[,;&+()]|\b(?:og|and|with|samt)\b)\s*/i)
      .map((name) => name.trim()).filter(Boolean);
    return subjects.some((name) => exactPhotoSubjects.has(normalize(name.replace(/^(?:frøken|garderobe\s*pigen)\s+/i, "")))) &&
      subjects.every((name) => /^[\p{Lu}\d][\p{L}\p{N}.'’-]*(?:\s+(?:[\p{Lu}\d][\p{L}\p{N}.'’-]*|(?:La|la|de|von|van|not|pigen))){0,4}$/u.test(name) ||
        exactPhotoSubjects.has(normalize(name)));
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
  const imageOwners = new Map();
  const imagesByLegacyPage = new Map();
  for (const page of pages.values()) {
    for (const item of page.gallery) {
      const image = imagePath(item.image);
      const legacyPage = publicPath(item.url);
      if (legacyPage) {
        if (!imagesByLegacyPage.has(legacyPage)) imagesByLegacyPage.set(legacyPage, new Set());
        imagesByLegacyPage.get(legacyPage).add(image);
      }
      if (eventForPath(page.path) !== page || isArticle(page.path)) continue;
      if (!imageOwners.has(image)) imageOwners.set(image, []);
      imageOwners.get(image).push(page);
    }
  }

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
    if (phrase === "ramonas rejse") {
      return [{key: ramonaFilmPath, label: menuLabel(ramonaFilm.label), href: menuDestination(ramonaFilm.url)}];
    }
    if (searchedPeople.size) {
      const profiles = [];
      for (const name of matchedPeople) {
        const performerPath = performerPaths.get(name);
        const djSlug = djProfiles.get(name);
        const label = name === "Trine Syberg" ? "ZenRapKat" : name;
        if (djSlug && (djQuery || !performerPath)) {
          const href = new URL(route(djFrontPath));
          href.hash = djProfileId(djSlug);
          profiles.push({key: href.href, label: `${label} · DJ-profil`, href: href.href});
        } else if (performerPath) {
          profiles.push({key: `profile:${performerPath}`, label: `${label} · Profil`, href: route(performerPath)});
        }
      }
      const articles = personArticles.filter(([name, , path]) => searchedPeople.has(normalize(name)) && isPressArticle(path))
        .map(([, label, path]) => ({key: path, label, href: route(path)}));
      return [...profiles, ...articles];
    }
    return [...pages.values()].filter((page) => isPressArticle(page.path)).flatMap((page) => {
      const title = normalize(page.title);
      const titleMatches = matches(page.title);
      const sentence = titleMatches ? page.title : matchingSentence(page.lines);
      if (!sentence) return [];
      const score = title === phrase ? 4 : titleMatches && title.startsWith(phrase) ? 3 : titleMatches ? 2 : 1;
      return [{key: textResultKey(page), title: page.title, score, label: shortenSentence(sentence), href: route(page.path)}];
    }).sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "da"));
  }

  async function loadJSON(file) {
    const response = await fetch(file, {cache: "no-cache"});
    if (!response.ok) throw new Error(`Kunne ikke hente ${file}`);
    return response.json();
  }

  function findPhotos(photoData, captionData) {
    const candidates = [];
    const addPhoto = ({event, image, caption, eventTitle, legacyPage = "", tags = []}, priority) => {
      if (!/^\/(?:dunst|assets)\/.*\.(?:jpe?g|png|gif|webp)$/i.test(image) || !caption) return;
      const assetPath = imagePath(image);
      const owners = imageOwners.get(assetPath) || [];
      const relatedEvent = eventForPath(legacyPage) || eventForPath(assetPath);
      const original = owners.find((page) => page === relatedEvent) || owners.find((page) => page.path === event) || owners[0];
      const source = original || pages.get(event);
      if (!source || isArticle(source.path)) return;
      const profile = performerProfiles.get(source.path);
      if (profile && searchedPeople.size && !searchedPeople.has(normalize(profile))) return;
      if (/(?:^|[/_-])(?:flyer|logo|plakat|poster|grafik|video)/i.test(image)) return;
      if (bodyParts.length) {
        if (!bodyParts.every((part) => tags.some((tag) => normalize(tag) === part)) ||
            !matches([caption, source.title, ...tags].join(" "))) return;
      } else if (!captionHasName(caption)) {
        return;
      }
      const normalizedCaption = normalize(caption);
      const names = photoNames.length ? photoNames : [phrase];
      const score = priority + (names.includes(normalizedCaption) ? 6 :
        names.some((name) => normalizedCaption.startsWith(`${name} `)) ? 3 : 0);
      const page = original || relatedEvent || eventForPath(source.path) || source;
      if (searchedPeople.has("ulle dulle") && page.path === "/dunst/recommends/2005/05_05_19_pause_01/index.html") return;
      const key = resultKey(page);
      const target = new URL(route(source.path), location.href);
      if (target.pathname.endsWith("/archive.html")) target.searchParams.set("photo", assetPath);
      candidates.push({key, assetPath, score, caption, image, date: page.date, eventTitle: eventTitle || page.title, eventHref: target.href});
    };
    for (const item of photoData) {
      if (item.eventTitle) addPage(item.event, item.eventTitle, item.date);
      addPhoto(item, 30);
    }
    for (const file of captionData) {
      for (const [key, caption] of Object.entries(file.captions || {})) {
        const [event, image] = key.split("|");
        if (image && typeof caption === "string" && caption.trim()) addPhoto({event, image, caption}, 20);
      }
    }
    if (!bodyParts.length) {
      if (searchesHairwerk) {
        // The profile identifies confirmed event photos even on pages with generic captions.
        for (const {url, label, images, image_alts: alts, alt} of window.DUNST_PREVIEW_DATA.hairwerk) {
          const event = publicPath(url);
          for (const [index, image] of images.entries()) {
            if (!imageOwners.get(imagePath(image))?.some((page) => page.path === event)) continue;
            addPhoto({event, image, eventTitle: label, caption: alts?.[index] || alt || `Hairwerk til ${label}`}, 17);
          }
        }
      }
      for (const photos of Object.values(dunstReviewedProfilePhotos)) {
        for (const {event, image, alt} of photos) addPhoto({event, image, caption: alt}, 24);
      }
      for (const page of pages.values()) {
        const pageCopy = new Set([page.title, ...page.lines].map(normalize));
        for (const {image, url, alt, detail_lines: lines = []} of page.gallery) {
          const destination = publicPath(url);
          if (isArticle(page.path) || isArticle(destination)) continue;
          const photoLines = searchedPeople.size && imagesByLegacyPage.get(destination)?.size > 1
            ? [] : lines.filter((line) => !pageCopy.has(normalize(line)));
          const caption = alt && captionIdentifiesPeople(alt) ? alt : photoLines
            .map((line) => line.split(/\b(?:photo|foto)(?:\s+by)?\s*:/i, 1)[0].trim())
            .find((line) => line && line.length <= 160 && !/\b(?:program|lineup|performances?)\s*:/i.test(line) && captionIdentifiesPeople(line));
          if (caption) addPhoto({event: page.path, image, caption, legacyPage: destination}, 10);
        }
      }
    }
    const events = new Set();
    const images = new Set();
    return candidates.sort((a, b) => b.score - a.score || b.date.localeCompare(a.date)).filter(({key, assetPath}) => {
      if (events.has(key) || images.has(assetPath)) return false;
      events.add(key);
      images.add(assetPath);
      return true;
    });
  }

  function renderGroup(title, hits, {photos = false} = {}) {
    if (!hits.length) return;
    const heading = document.createElement("h2");
    heading.textContent = `${title} (${hits.length})`;
    const list = document.createElement("ul");
    list.className = photos ? "search-photo-grid" : "search-text-list";
    for (const hit of hits) {
      const row = document.createElement("li");
      const link = document.createElement("a");
      row.append(link);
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
    }
    results.append(heading, list);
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
    const total = photos.length + pageHits.length;
    status.textContent = total ? `${total === 1 ? "1 resultat" : `${total} resultater`} for “${query}”.` : `Ingen resultater for “${query}”.`;
    if (files.some((file) => file.status === "rejected")) {
      status.append(" Nogle billedoplysninger kunne ikke hentes.");
    } else if (bodyParts.length && !photos.length) {
      status.append(" Der er endnu ingen billedtræffere med det søgeord.");
    }
    renderGroup("Billeder", photos, {photos: true});
    renderGroup("Tekstresultater", pageHits);
  }
  search();
})();
