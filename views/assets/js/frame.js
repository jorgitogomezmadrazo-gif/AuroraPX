import { values, route, cipherText, homoglyphText } from 'build:invisiproxy';
import { proxiedFrameUrl } from '../../../src/browser/frame-url.ts';
import { autoSiteFixes } from '../../../src/browser/site-fixes.ts';
import {
  maxTabs,
  parseBookmarks,
  parseSession,
  toggleBookmark,
  webUrl,
} from '../../../src/browser/tabs.ts';

(() => {
  const namespace = values.storageNamespace;
  const sessionKey = `${namespace}-tabs`;
  const openKey = `${namespace}-open-url`;
  const lastKey = `${namespace}-frame-url`;
  const bookmarksKey = `${namespace}-bookmarks`;
  const sandboxPermissions =
    'allow-forms allow-modals allow-orientation-lock allow-pointer-lock allow-presentation allow-same-origin allow-scripts allow-downloads';

  const read = (storage, key) => {
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  };
  const write = (storage, key, value) => {
    try {
      storage.setItem(key, value);
    } catch {}
  };
  const forget = (storage, key) => {
    try {
      storage.removeItem(key);
    } catch {}
  };
  const setting = (name) => {
    try {
      return JSON.parse(localStorage.getItem(`${namespace}-storage`))?.[name];
    } catch {
      return undefined;
    }
  };

  const byId = (id) => document.getElementById(id);
  const loaderDismiss = () => loader?.getElementsByClassName('loader-dismiss')[0];
  const closedRoot = (host, sheet, ...children) => {
    const root = host.attachShadow({ mode: 'closed' });
    const styles = document.createElement('link');
    styles.rel = 'stylesheet';
    styles.href = sheet;
    host.hidden = true;
    const reveal = () => (host.hidden = false);
    styles.addEventListener('load', reveal, { once: true });
    styles.addEventListener('error', reveal, { once: true });
    root.append(styles, ...children);
    return root;
  };
  const host = byId('tab-frames');
  const container = closedRoot(host, route('assets/css/tab-frames.css'), ...host.children);
  const omnibar = byId('pr-sj');
  const omniInput = byId('search-input');
  const omniHost = document.createElement('span');
  omniInput.before(omniHost);
  const omniRoot = closedRoot(omniHost, route('assets/css/omnibox.css'), omniInput);
  const omniFocused = () => omniRoot.activeElement === omniInput;
  const loader = document.getElementsByClassName('loader')[0];
  const loaderText = loader?.getElementsByClassName('loader-text')[0];
  const toggle = byId('omnibar-toggle');
  const tabList = byId('tab-list');
  const newTabButton = byId('new-tab');
  const bookmarkToggle = byId('bookmark-toggle');
  const bookmarksMenu = byId('bookmarks-menu');
  const bookmarksList = byId('bookmarks-list');
  const bookmarksEmpty = byId('bookmarks-empty');
  const nativeQuery = Document.prototype.querySelector;
  const nativeAttribute = Element.prototype.getAttribute;

  window.$auExtReady = window.$auExtReady || new Promise((resolve) => { window.$auExtResolve = resolve; });
  let tabSeq = 0;
  const tabs = [];
  let active = null;
  let bundle = null;
  let bookmarks = parseBookmarks(read(localStorage, bookmarksKey));
  let restarting = false;
  let restartDismissed = false;
  const restartPrompt = () => setting('HideRestartPrompt') !== true;

  const documentOf = (tab) => {
    try {
      return tab.iframe.contentDocument;
    } catch {
      return null;
    }
  };
  const hostname = (url) => {
    try {
      return new URL(url).hostname;
    } catch {
      return '';
    }
  };
  const titleOf = (tab) =>
    documentOf(tab)?.title?.trim() || hostname(tab.url) || tabList.dataset.untitled;

  const randomTitle = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(5 + Math.floor(Math.random() * 6))), (byte) =>
      String.fromCharCode(97 + (byte % 26))
    ).join('');

  const icon = (className) => {
    const element = document.createElement('i');
    element.className = className;
    element.setAttribute('aria-hidden', 'true');
    return element;
  };
  const faviconUrl = (tab) => {
    const doc = documentOf(tab);
    const link = doc && nativeQuery.call(doc, 'link[rel~="icon"][href]');
    return link ? new URL(nativeAttribute.call(link, 'href'), location.origin).href : '';
  };
  /* Outline mode (aurora-theme.js) swaps a site's icon for a line/brand icon. It needs the real
     hostname because the favicon URL of a proxied page is not the site's own address. */
  const outlineOn = (host) => {
    try {
      return Boolean(host && window.auTheme && window.auTheme.outlineHas && window.auTheme.outlineHas(host));
    } catch {
      return false;
    }
  };
  const BLANK_ICON = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const faviconOf = (url, host) => {
    /* a site without its own icon still gets its outline icon while Outline is on */
    if (!url && !outlineOn(host)) return icon('fas fa-globe');
    const image = new Image();
    image.alt = '';
    if (host) image.setAttribute('data-au-host', host);
    /* Outline mode: put the line icon on the image right here, so it never depends on the page
       noticing a new image later. aurora-theme.js keeps it up to date from then on. */
    let outline = null;
    try {
      outline = host && window.auTheme && window.auTheme.outlineIcon ? window.auTheme.outlineIcon(host) : null;
    } catch {}
    if (outline) {
      image.setAttribute('data-au-src', url || BLANK_ICON);
      image.setAttribute('data-au-cur', outline.uri);
      image.setAttribute('data-au-col', outline.color);
      image.setAttribute('data-au-ol', '1');
      image.src = outline.uri;
      return image;
    }
    image.src = url || BLANK_ICON;
    if (url)
      image.addEventListener('error', () => image.replaceWith(icon('fas fa-globe')), {
        once: true,
      });
    return image;
  };
  const outlineNow = () => {
    try {
      if (window.auTheme && window.auTheme.outlineSync) window.auTheme.outlineSync();
    } catch {}
  };
  const iconFlag = (host) => (outlineOn(host) ? 'o|' : '');

  const save = () =>
    write(
      sessionStorage,
      sessionKey,
      JSON.stringify({ urls: tabs.map((tab) => tab.url), active: tabs.indexOf(active) })
    );

  const syncLoader = () => {
    if (!loader) return;
    // Dismissed, the restart prompt leaves tabs usable offline.
    const prompt = restarting && !restartDismissed;
    loader.classList.toggle('loader-restarting', prompt);
    loader.classList.toggle(
      'loader-active',
      prompt || Boolean(active?.loading)
    );
  };
  const syncChip = (tab) => {
    tab.label.textContent = cipherText(titleOf(tab));
    tab.iframe.classList.toggle('proxy-tab-blank', !tab.url);
    tab.chip.hidden = !tab.url;
    const url = tab.loading ? '' : faviconUrl(tab);
    const host = hostname(tab.url);
    const key = tab.loading ? 'loading' : iconFlag(host) + host + '|' + url;
    if (tab.iconKey === key) return;
    tab.iconKey = key;
    tab.open.firstElementChild.replaceWith(
      tab.loading ? icon('fas fa-circle-notch fa-spin') : faviconOf(url, host)
    );
    outlineNow();
  };
  const setLoading = (tab, loading) => {
    tab.loading = loading;
    if (tab === active) syncLoader();
    syncChip(tab);
  };

  const applySandbox = (iframe) => {
    if (setting('Sandbox') === true) iframe.setAttribute('sandbox', sandboxPermissions);
    else iframe.removeAttribute('sandbox');
  };

  const retryError = (tab, doc) => {
    const failed = doc.head?.querySelector("meta[itemprop='http-status'][content='404']");
    if (!failed) {
      tab.errors = 0;
      return false;
    }
    if (tab.errors >= 5) return false;
    tab.errors++;
    tab.frame.reload();
    return true;
  };

  const watch = (tab) =>
    setTimeout(() => {
      const doc = documentOf(tab);
      if (!doc || doc.URL === 'about:blank') {
        if (!tab.url) setLoading(tab, false);
        return;
      }
      applySandbox(tab.iframe);
      tab.iframe.contentWindow.addEventListener('beforeunload', () =>
        setLoading(tab, true)
      );
      const update = () => {
        if (doc.readyState !== 'complete') setLoading(tab, true);
        else if (!retryError(tab, doc)) setLoading(tab, false);
        syncChip(tab);
      };
      doc.addEventListener('readystatechange', update);
      update();
    });

  const favBookmarks = () => {
    const url = webUrl(active?.url);
    const saved = Boolean(url) && bookmarks.some((bookmark) => bookmark.url === url);
    const label = saved ? bookmarkToggle.dataset.remove : bookmarkToggle.dataset.add;
    bookmarkToggle.disabled = !url;
    bookmarkToggle.classList.toggle('bookmark-saved', saved);
    bookmarkToggle.setAttribute('aria-pressed', String(saved));
    bookmarkToggle.setAttribute('aria-label', label);
    bookmarkToggle.title = homoglyphText(label);
    bookmarkToggle.firstElementChild.className = `${saved ? 'fas' : 'far'} fa-star`;
  };
  const syncStrip = () => {
    newTabButton.disabled = tabs.length >= maxTabs;
    for (const tab of tabs) {
      const current = tab === active;
      tab.chip.classList.toggle('tab-chip-active', current);
      tab.open.setAttribute('aria-selected', String(current));
      tab.open.tabIndex = current ? 0 : -1;
    }
    active?.chip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  const isolateFor = (url) => {
    if (
      crossOriginIsolated ||
      !autoSiteFixes(url) ||
      document.cookie.split('; ').includes(`${'AutoSiteFixes'}=true`) // quoted so the cookie name gets the build's settings token
    )
      return false;
    document.cookie = `${'AutoSiteFixes'}=true; path=/; SameSite=None; Secure;`;
    save();
    location.reload();
    return true;
  };

  const navigate = (tab, url) => {
    tab.url = url;
    tab.started = true;
    if (isolateFor(url)) return;
    setLoading(tab, true);
    tab.frame.go(url);
    save();
  };

  /* aurora:// addresses: Movies is shuttletv.pk shown as aurora://movies;
     Games is a page of its own (aurora://games) */
  const MOVIES_URL = 'https://shuttletv.pk';
  const isMovies = (url) => hostname(url).replace(/^www\./, '') === 'shuttletv.pk';
  const shown = (url) => {
    if (isMovies(url)) return 'aurora://movies';
    try { return window.$auSapphire ? window.$auSapphire.displayUrl(url) : url; } catch { return url; }
  };
  let internalView = false;
  window.addEventListener('au-view-change', (e) => {
    internalView = e.detail === 'games' || e.detail === 'music' || e.detail === 'manga' || e.detail === 'extensions' || e.detail === 'chat' || e.detail === 'account';
    if (internalView) {
      omniInput.value = 'aurora://' + e.detail;
      if (lockEl) lockEl.hidden = true;
    } else if (active) {
      omniInput.value = shown(active.url || '');
      syncLock();
    }
  });
  window.addEventListener('au-view', (e) => {
    if (e.detail !== 'movies') return;
    const existing = tabs.find((t) => t.url && isMovies(t.url));
    if (existing) {
      activate(existing);
      return;
    }
    window.dispatchEvent(new CustomEvent('au-open', { detail: MOVIES_URL }));
  });

  /* lock icon in the address bar: green = https, red = not secure */
  const lockEl = byId('au-lock');
  const syncLock = () => {
    if (!lockEl) return;
    if (internalView) { lockEl.hidden = true; return; }
    const url = active?.url || '';
    lockEl.hidden = !url;
    const secure = /^https:/i.test(url);
    lockEl.classList.toggle('au-secure', secure);
    lockEl.classList.toggle('au-insecure', !secure);
    lockEl.title = secure ? 'Secure connection' : 'Not secure';
  };

  /* audio + dynamic island: the toolbar pill shows what is playing, either a site in one of the tabs or Aurora music,
     and swells open (spring, like the iPhone's island) into a card with controls. Aurora music comes from
     aurora-music.js (window.__auMusic + the au-music-state / au-music-tick events); site audio is read from the tabs. */
  const audioBox = byId('au-audio');
  const mediaOf = (tab) => {
    const found = [];
    const walk = (doc, depth) => {
      try {
        found.push(...Document.prototype.querySelectorAll.call(doc, 'audio,video'));
        if (depth > 2) return;
        for (const frame of Document.prototype.querySelectorAll.call(doc, 'iframe')) {
          try {
            if (frame.contentDocument) walk(frame.contentDocument, depth + 1);
          } catch {}
        }
      } catch {}
    };
    const doc = documentOf(tab);
    if (doc) walk(doc, 0);
    return found;
  };
  let audioTab = null; /* the tab that is making sound right now */
  let siteTab = null; /* the tab the pill is about (kept for a while after you pause it, so you can resume) */
  let siteSeen = 0;
  let siteEls = [];
  let siteMeta = { title: '', artist: '' };
  let music = null; /* last state from aurora-music.js */
  let lastSrc = 'site';
  let audioKey = '';
  let islandOpen = false;
  let islandTimer = 0;
  const AI = {
    play: '<path d="M8 5v14l11-7z"/>',
    pause: '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>',
    prev: '<path d="M6 6h2v12H6zM9.5 12 18 6v12z"/>',
    next: '<path d="M16 6h2v12h-2zM6 18V6l8.5 6z"/>',
    vol: '<path d="M3 10v4h4l5 4V6L7 10H3z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    mute: '<path d="M3 10v4h4l5 4V6L7 10H3z"/><path d="m16 9.5 5 5m0-5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    open: '<path d="M7 17 17 7M8 7h9v9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    note: '<path d="M9 18V5l12-2v13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="18" r="3" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="18" cy="16" r="3" fill="none" stroke="currentColor" stroke-width="1.9"/>',
  };
  const aiSvg = (name, size = 18) =>
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor" aria-hidden="true">${AI[name]}</svg>`;
  const fmtTime = (t) => {
    t = Math.max(0, Math.floor(t || 0));
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  };
  const musicApi = () => window.__auMusic || null;

  /* what the pill is about: music or a site, whichever is playing (the one you started last if both are) */
  const source = () => {
    const m = music?.has ? music : null;
    const musicOn = Boolean(m?.playing);
    const siteOn = Boolean(audioTab);
    if (musicOn && siteOn) return lastSrc;
    if (musicOn) return 'music';
    if (siteOn) return 'site';
    if (lastSrc === 'site' && siteTab) return 'site';
    if (m) return 'music';
    if (siteTab) return 'site';
    return 'idle';
  };
  const primaryEl = () => siteEls.find((el) => !el.paused && !el.ended) || siteEls.find((el) => el.readyState > 0) || siteEls[0] || null;
  const siteProgress = () => {
    const el = primaryEl();
    const dur = el && Number.isFinite(el.duration) && el.duration > 0 && el.duration < 86400 ? el.duration : 0;
    return { cur: el ? el.currentTime : 0, dur };
  };
  const siteToggle = () => {
    const playing = siteEls.filter((el) => !el.paused && !el.ended);
    if (playing.length) for (const el of playing) el.pause();
    else {
      const el = primaryEl();
      if (el) Promise.resolve(el.play()).catch(() => {});
    }
    setTimeout(pollAudio, 150);
  };
  const siteMute = () => {
    if (!siteTab) return;
    siteTab.muted = !siteTab.muted;
    for (const el of mediaOf(siteTab)) el.muted = siteTab.muted;
    paintAudio();
  };

  const el = {};
  const island = audioBox ? document.createElement('div') : null;
  if (island) {
    island.id = 'au-island';
    island.hidden = true;
    island.setAttribute('role', 'dialog');
    island.setAttribute('aria-label', 'Now playing');
    island.innerHTML =
      '<div class="ai-body">' +
      '<div class="ai-row"><span class="ai-art"></span><div class="ai-meta"><b class="ai-t"></b><small class="ai-a"></small><em class="ai-src"></em></div>' +
      '<span class="ai-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span></div>' +
      '<div class="ai-prog"><span class="ai-c">0:00</span><div class="ai-track" role="slider" aria-label="Seek" tabindex="0"><i class="ai-fill"></i></div><span class="ai-d">0:00</span></div>' +
      '<div class="ai-btns"><button type="button" data-ai="prev" aria-label="Previous"></button><button type="button" data-ai="pp" class="ai-pp" aria-label="Play or pause"></button>' +
      '<button type="button" data-ai="next" aria-label="Next"></button><button type="button" data-ai="mute" aria-label="Mute"></button>' +
      '<button type="button" data-ai="open" aria-label="Open"></button></div>' +
      '<button type="button" class="ai-other" data-ai="other" hidden><span class="ai-oico"></span><span class="ai-otext"></span><span class="ai-oact"></span></button>' +
      '</div>';
    document.body.append(island);
    for (const key of ['art', 't', 'a', 'src', 'c', 'd', 'fill', 'track', 'other', 'oico', 'otext', 'oact'])
      el[key] = island.querySelector(`.ai-${key}`);
  }

  const labelOf = (src) => {
    if (src === 'music' && music) {
      return { title: music.title, sub: music.artist, tag: 'Aurora Music', playing: music.playing, muted: music.muted, skip: true, ctl: true };
    }
    if (src === 'site' && siteTab) {
      const host = hostname(siteTab.url);
      return {
        title: cipherText(siteMeta.title || titleOf(siteTab)),
        sub: siteMeta.artist ? cipherText(siteMeta.artist) : '',
        tag: host,
        playing: Boolean(audioTab),
        muted: Boolean(siteTab.muted),
        skip: false,
        ctl: siteEls.length > 0,
      };
    }
    return { title: 'Nothing playing', sub: '', tag: '', playing: false, muted: false, skip: false, ctl: false };
  };
  const progressOf = (src) => (src === 'music' && music ? { cur: music.cur, dur: music.dur } : src === 'site' ? siteProgress() : { cur: 0, dur: 0 });
  const setArt = (box, src, label) => {
    /* box = a span that shows the cover (music), the site's favicon, or the music note */
    const key = `${src}|${label.url || ''}|${label.host || ''}|${src === 'music' ? music?.rawArt || '' : ''}`;
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.textContent = '';
    if (src === 'music' && music?.art) {
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.onerror = () => {
        if (music?.rawArt && !img.dataset.tried) {
          img.dataset.tried = '1';
          img.src = music.rawArt;
        } else box.innerHTML = aiSvg('note', 14);
      };
      img.src = music.art;
      box.append(img);
    } else if (src === 'site' && siteTab) box.append(faviconOf(label.url, label.host));
    else box.append(icon('fas fa-music'));
  };
  const paintProgress = (src) => {
    const { cur, dur } = progressOf(src);
    const ratio = dur ? Math.min(1, cur / dur) : 0;
    const bar = byId('au-audio-prog');
    if (bar) {
      bar.hidden = !dur;
      bar.firstElementChild.style.transform = `scaleX(${ratio})`;
    }
    if (islandOpen && island) {
      el.fill.style.transform = `scaleX(${ratio})`;
      el.c.textContent = fmtTime(cur);
      el.d.textContent = dur ? fmtTime(dur) : 'live';
      el.track.classList.toggle('ai-live', !dur);
    }
  };
  const paintAudio = () => {
    if (!audioBox) return;
    const src = source();
    const info = labelOf(src);
    const text = byId('au-audio-text');
    const sub = byId('au-audio-sub');
    const ctl = byId('au-audio-ctl');
    const mute = byId('au-audio-mute');
    const main = byId('au-audio-main');
    const pp = byId('au-audio-pp');
    audioBox.classList.toggle('au-playing', info.playing);
    audioBox.classList.toggle('au-paused', !info.playing && src !== 'idle');
    audioBox.classList.toggle('au-muted', info.muted);
    audioBox.dataset.src = src;
    text.textContent = info.title;
    sub.textContent = info.sub || info.tag;
    main.title = info.title + (info.sub || info.tag ? ` - ${info.sub || info.tag}` : '');
    ctl.hidden = !info.ctl;
    const prevBtn = byId('au-audio-prev');
    const nextBtn = byId('au-audio-next');
    prevBtn.hidden = nextBtn.hidden = !info.skip;
    if (!prevBtn.dataset.v) (prevBtn.dataset.v = '1'), (prevBtn.innerHTML = aiSvg('prev', 15)), (nextBtn.innerHTML = aiSvg('next', 15));
    const ppHtml = aiSvg(info.playing ? 'pause' : 'play', 15);
    if (pp.dataset.v !== ppHtml) (pp.dataset.v = ppHtml), (pp.innerHTML = ppHtml);
    pp.title = pp.ariaLabel = info.playing ? 'Pause' : 'Play';
    mute.disabled = src === 'idle';
    const muteHtml = aiSvg(info.muted ? 'mute' : 'vol', 15);
    if (mute.dataset.v !== muteHtml) (mute.dataset.v = muteHtml), (mute.innerHTML = muteHtml);
    mute.title = mute.ariaLabel = info.muted ? 'Unmute' : 'Mute';
    const host = src === 'site' && siteTab ? hostname(siteTab.url) : '';
    const url = src === 'site' && siteTab ? faviconUrl(siteTab) : '';
    const label = { url, host };
    const flag = src === 'site' ? iconFlag(host) : '';
    const ico = byId('au-audio-ico');
    const key = `${src}|${flag}|${music?.art || ''}`;
    if (key !== audioKey) {
      audioKey = key;
      ico.dataset.key = '';
    }
    setArt(ico, src, { ...label, host: flag + host });
    paintProgress(src);
    if (islandOpen) paintIsland(src, info);
  };
  const paintIsland = (src, info) => {
    el.t.textContent = info.title;
    el.a.textContent = info.sub;
    el.src.textContent = src === 'music' ? 'Aurora Music' : src === 'site' ? `From ${info.tag}` : '';
    const host = src === 'site' && siteTab ? hostname(siteTab.url) : '';
    setArt(el.art, src, { url: src === 'site' && siteTab ? faviconUrl(siteTab) : '', host: (src === 'site' ? iconFlag(host) : '') + host });
    island.classList.toggle('ai-playing', info.playing);
    island.dataset.src = src;
    const q = (name) => island.querySelector(`[data-ai="${name}"]`);
    q('prev').innerHTML = aiSvg('prev', 20);
    q('next').innerHTML = aiSvg('next', 20);
    q('prev').hidden = q('next').hidden = !info.skip;
    q('pp').innerHTML = aiSvg(info.playing ? 'pause' : 'play', 22);
    q('pp').hidden = !info.ctl;
    q('mute').innerHTML = aiSvg(info.muted ? 'mute' : 'vol', 18);
    q('mute').title = q('mute').ariaLabel = info.muted ? 'Unmute' : 'Mute';
    q('open').innerHTML = aiSvg('open', 17);
    q('open').title = q('open').ariaLabel = src === 'music' ? 'Open Music' : 'Go to tab';
    q('open').hidden = src === 'site' ? !siteTab || siteTab === active : src !== 'music' || Boolean(music?.onPage);
    /* both are playing: a row for the other one, with a button to pause it */
    const other = src === 'music' ? (audioTab ? 'site' : '') : music?.playing ? 'music' : '';
    el.other.hidden = !other;
    if (other) {
      el.otext.textContent = other === 'music' ? `${music.title} - Aurora Music` : cipherText(siteMeta.title || titleOf(audioTab));
      el.oico.innerHTML = aiSvg(other === 'music' ? 'note' : 'vol', 15);
      el.oact.textContent = other === 'music' ? 'Pause' : 'Mute';
      el.other.dataset.other = other;
    }
    island.style.setProperty('--ai-h', other ? '226px' : '176px');
  };

  /* the pill opens into the card: the card starts exactly on the pill and grows (and shrinks back) with a spring */
  const place = (rect, radius) => {
    /* the corner radius is always a real number (never 999px): a huge radius is clamped by the browser while the card is small,
       then drops all at once, which showed up as a hard square for a split second when the card opened or closed */
    island.style.borderRadius = radius === undefined ? '' : `${radius}px`;
    island.style.left = `${rect.left}px`;
    island.style.top = `${rect.top}px`;
    island.style.width = `${rect.width}px`;
    island.style.height = `${rect.height}px`;
  };
  const targetRect = (pill) => {
    const w = Math.min(380, window.innerWidth - 24);
    const h = parseInt(getComputedStyle(island).getPropertyValue('--ai-h'), 10) || 176;
    const left = Math.max(12, Math.min(pill.left + pill.width / 2 - w / 2, window.innerWidth - w - 12));
    return { left, top: Math.max(6, pill.top), width: w, height: h };
  };
  const armAuto = (ms) => {
    clearTimeout(islandTimer);
    islandTimer = ms ? setTimeout(() => closeIsland(), ms) : 0;
  };
  const openIsland = (auto) => {
    if (!island) return;
    if (islandOpen) return armAuto(auto ? 4200 : 0);
    islandOpen = true;
    const pill = audioBox.getBoundingClientRect();
    el.art.dataset.key = '';
    paintAudio();
    island.hidden = false;
    island.classList.remove('ai-open');
    island.style.transition = 'none';
    place(pill, pill.height / 2);
    island.style.opacity = '0';
    void island.offsetWidth;
    island.style.transition = '';
    requestAnimationFrame(() => {
      if (!islandOpen) return;
      island.style.opacity = '1';
      place(targetRect(pill));
      island.classList.add('ai-open');
      audioBox.classList.add('au-island-on');
    });
    byId('au-audio-main').setAttribute('aria-expanded', 'true');
    armAuto(auto ? 4200 : 0);
  };
  const closeIsland = () => {
    if (!island || !islandOpen) return;
    islandOpen = false;
    clearTimeout(islandTimer);
    const back = audioBox.getBoundingClientRect();
    place(back, back.height / 2);
    island.classList.remove('ai-open');
    byId('au-audio-main').setAttribute('aria-expanded', 'false');
    setTimeout(() => {
      if (islandOpen) return;
      island.hidden = true;
      audioBox.classList.remove('au-island-on');
    }, 380);
  };

  const pollAudio = () => {
    if (!audioBox) return;
    const api = musicApi();
    if (api) music = api.state();
    if (document.hidden) return;
    for (const tab of tabs) {
      const media = mediaOf(tab);
      if (tab.muted) for (const m of media) if (!m.muted) m.muted = true;
      tab.audible = media.some((m) => !m.paused && !m.ended && m.readyState > 2);
    }
    const was = audioTab;
    audioTab = (active?.audible && active) || tabs.find((t) => t.audible) || null;
    if (audioTab) {
      if (audioTab !== was) lastSrc = 'site';
      siteTab = audioTab;
      siteSeen = Date.now();
    } else if (siteTab && (!tabs.includes(siteTab) || Date.now() - siteSeen > 120000)) siteTab = null;
    siteEls = siteTab ? mediaOf(siteTab) : [];
    siteMeta = { title: '', artist: '' };
    if (siteTab) {
      try {
        const md = documentOf(siteTab)?.defaultView?.navigator?.mediaSession?.metadata;
        if (md) siteMeta = { title: String(md.title || ''), artist: String(md.artist || '') };
      } catch {}
    }
    paintAudio();
  };
  if (audioBox) {
    /* a lighter tick (4x a second) keeps the progress moving while the card is open or a site is playing */
    setInterval(() => {
      if (document.hidden || (!islandOpen && source() !== 'site')) return;
      paintProgress(source());
    }, 250);
    window.addEventListener('au-music-state', (event) => {
      music = event.detail.state;
      if (event.detail.kind === 'track' || event.detail.kind === 'play') lastSrc = 'music';
      paintAudio();
      if (event.detail.kind === 'track' && !music.onPage) openIsland(true); /* a new song swells the island for a moment */
    });
    window.addEventListener('au-music-tick', (event) => {
      if (!music) return;
      music.cur = event.detail.cur;
      if (event.detail.dur) music.dur = event.detail.dur;
      if (source() === 'music') paintProgress('music');
    });
    const onPlayPause = () => {
      if (source() === 'music') musicApi()?.toggle();
      else siteToggle();
    };
    const onMute = () => {
      if (source() === 'music') musicApi()?.toggleMute();
      else siteMute();
    };
    byId('au-audio-main').addEventListener('click', () => (islandOpen ? closeIsland() : openIsland(false)));
    byId('au-audio-pp').addEventListener('click', onPlayPause);
    byId('au-audio-mute').addEventListener('click', onMute);
    byId('au-audio-prev').addEventListener('click', () => musicApi()?.prev());
    byId('au-audio-next').addEventListener('click', () => musicApi()?.next());
    island.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-ai]');
      if (!btn) return;
      const act = btn.dataset.ai;
      if (act === 'pp') onPlayPause();
      else if (act === 'mute') onMute();
      else if (act === 'prev') musicApi()?.prev();
      else if (act === 'next') musicApi()?.next();
      else if (act === 'open') {
        if (source() === 'music') musicApi()?.open();
        else if (siteTab && siteTab !== active) siteTab.open.click();
        closeIsland();
        return;
      } else if (act === 'other') {
        if (btn.dataset.other === 'music') {
          if (music?.playing) musicApi()?.toggle();
        } else if (audioTab) {
          audioTab.muted = true;
          for (const m of mediaOf(audioTab)) m.muted = true;
        }
      }
      armAuto(0);
      paintAudio();
    });
    const seekFrom = (event) => {
      const { dur } = progressOf(source());
      if (!dur) return;
      const rect = el.track.getBoundingClientRect();
      const t = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) * dur;
      if (source() === 'music') musicApi()?.seek(t);
      else {
        const m = primaryEl();
        if (m) m.currentTime = t;
      }
      paintProgress(source());
    };
    el.track.addEventListener('pointerdown', (event) => {
      seekFrom(event);
      const move = (e) => seekFrom(e);
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
    island.addEventListener('pointerenter', () => islandTimer && armAuto(0));
    document.addEventListener('pointerdown', (event) => {
      if (islandOpen && !island.contains(event.target) && !audioBox.contains(event.target)) closeIsland();
    }, true);
    window.addEventListener('blur', () => islandOpen && closeIsland()); /* you clicked into a page */
    window.addEventListener('resize', () => islandOpen && closeIsland());
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && islandOpen) closeIsland();
    });
    paintAudio();
    setInterval(pollAudio, 1000);
  }

  /* split view: two tabs side by side (aurora-frame.js asks for it) */
  let split = null;
  const applySplit = () => {
    for (const t of tabs) t.iframe.classList.remove('split-a', 'split-b');
    if (split && (!tabs.includes(split.a) || !tabs.includes(split.b) || (active !== split.a && active !== split.b))) split = null;
    if (split) {
      split.a.iframe.classList.add('split-a');
      split.b.iframe.classList.add('split-b');
      for (const t of [split.a, split.b]) {
        if (!t.started) {
          t.started = true;
          if (t.url) navigate(t, t.url);
        }
      }
    }
    host.classList.toggle('au-split-on', Boolean(split));
    window.dispatchEvent(new CustomEvent('au-split-state', { detail: { on: Boolean(split) } }));
  };
  window.addEventListener('au-split-pick', (e) => {
    const t = tabs.find((x) => x.chip === e.detail);
    if (!t || !active || t === active || !t.url) return;
    split = { a: active, b: t };
    applySplit();
  });
  window.addEventListener('au-split-off', () => {
    split = null;
    applySplit();
  });
  // pressing inside the other half makes that tab the active one
  window.addEventListener('blur', () => {
    setTimeout(() => {
      if (!split) return;
      const other = active === split.a ? split.b : split.a;
      if (container.activeElement === other.iframe) activate(other);
    }, 0);
  });

  const onUrl = (tab, url) => {
    tab.url = url;
    queueMicrotask(() => tabEvent('updated', tab));
    if (isolateFor(url)) return;
    if (tab === active) {
      if (!omniFocused() && !internalView) omniInput.value = shown(url);
      favBookmarks();
      syncLock();
    }
    syncChip(tab);
    save();
  };

  const createTab = (url, iframe) => {
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.className = 'proxy-tab';
      iframe.allow = 'fullscreen';
      container.append(iframe);
    }
    iframe.title = values.usingSEO ? tabList.dataset.untitled : randomTitle();
    const tab = { id: ++tabSeq, iframe, url, started: false, loading: false, errors: 0 };
    tab.frame = bundle.createFrame(iframe, (href) => onUrl(tab, href), tab.id);
    iframe.addEventListener('load', () => watch(tab));
    applySandbox(iframe);
    tab.chip = document.createElement('div');
    tab.chip.className = 'tab-chip';
    tab.open = document.createElement('button');
    tab.open.type = 'button';
    tab.open.className = 'tab-chip-open';
    tab.open.setAttribute('role', 'tab');
    const label = cipherOf('tab-chip-title', '');
    tab.label = label.firstElementChild;
    tab.open.append(icon('fas fa-globe'), label);
    tab.open.addEventListener('click', () => activate(tab));
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'tab-chip-close';
    close.title = homoglyphText(tabList.dataset.close);
    close.setAttribute('aria-label', tabList.dataset.close);
    close.append(icon('fas fa-times'));
    close.addEventListener('click', () => closeTab(tab));
    tab.chip.addEventListener('mousedown', (event) => {
      if (event.button === 1) event.preventDefault();
    });
    tab.chip.addEventListener('auxclick', (event) => {
      if (event.button === 1) closeTab(tab);
    });
    tab.chip.append(tab.open, close);
    tabList.append(tab.chip);
    tabs.push(tab);
    syncChip(tab);
    syncStrip();
    tabEvent('created', tab);
    return tab;
  };

  /* floating windows: a tab shown in a small movable window (the window itself is drawn by aurora-frame.js) */
  function setFloat(tab, on) {
    if (Boolean(tab.floating) === on) return true;
    tab.floating = on;
    tab.iframe.classList.toggle('au-fwf', on);
    tab.chip.classList.toggle('au-fwtab', on);
    window.dispatchEvent(new CustomEvent(on ? 'au-fw-add' : 'au-fw-dock', { detail: tab.id }));
    /* no window got drawn (the window script is missing or failed): put the tab back as an ordinary one */
    if (on && !(window.auFloat && window.auFloat.has(tab.id))) {
      tab.floating = false;
      tab.iframe.classList.remove('au-fwf');
      tab.chip.classList.remove('au-fwtab');
      return false;
    }
    return true;
  }

    let afterActivateRaf = 0;
  const afterActivate = () => {
    afterActivateRaf = 0;
    if (!active) return;
    syncStrip();
    favBookmarks();
    syncLock();
    if (!split) applySplit();
    save();
  };
  const activate = (tab) => {
    for (const other of tabs) {
      if (other === tab) continue;
      other.iframe.classList.remove('active-tab');
      other.iframe.removeAttribute('id');
    }
    active = tab;
    if (tab.floating) setFloat(tab, false); /* opening a floating window's tab in full docks it */
    tab.iframe.classList.add('active-tab');
    tab.iframe.id = 'frame';
    bundle.frame = tab.frame;
    if (!tab.started) {
      tab.started = true;
      if (tab.url) navigate(tab, tab.url);
    }
    if (!omniFocused() && !internalView) omniInput.value = shown(tab.url);
    syncLoader();
    if (split) applySplit();
    tabEvent('activated', tab);
    // Everything that is not needed to show the new tab waits one frame, and only the last switch's work runs.
    // Switching tabs quickly used to redo all of it (strip scroll = forced layout, storage write...) for every click.
    if (!afterActivateRaf) afterActivateRaf = requestAnimationFrame(afterActivate);
  };

  const closeTab = (tab) => {
    const index = tabs.indexOf(tab);
    tabs.splice(index, 1);
    tabEvent('removed', tab);
    const frames = bundle.controller.frames;
    if (frames.includes(tab.frame)) frames.splice(frames.indexOf(tab.frame), 1);
    tab.iframe.remove();
    tab.chip.remove();
    if (tab === active) {
      active = null;
      const rest = tabs.filter((t) => !t.floating);
      activate(rest[Math.min(index, rest.length - 1)] ?? createTab(''));
    } else {
      syncStrip();
      applySplit();
      save();
    }
  };

  const closeMenus = () => {
    if (bookmarksMenu.parentElement.contains(document.activeElement))
      document.activeElement.blur();
  };

  const textOf = (className, text) => {
    const element = document.createElement('span');
    element.className = className;
    element.textContent = text;
    return element;
  };
  const cipherOf = (className, text) => {
    const element = textOf(className, '');
    const inner = document.createElement(values.fontCipher.tag || 'span');
    inner.textContent = cipherText(text);
    element.append(inner);
    return element;
  };

  const menuRow = ({ content, onOpen, removeLabel, onRemove }) => {
    const item = document.createElement('li');
    item.className = 'frame-menu-row';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'frame-menu-open';
    open.append(...content);
    open.addEventListener('click', onOpen);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'frame-menu-remove';
    remove.title = homoglyphText(removeLabel);
    remove.setAttribute('aria-label', removeLabel);
    remove.append(icon('fas fa-times'));
    remove.addEventListener('click', onRemove);
    item.append(open, remove);
    return item;
  };

  const saveBookmarks = () =>
    write(localStorage, bookmarksKey, JSON.stringify(bookmarks));

  const renderBookmarks = () => {
    bookmarksList.replaceChildren(
      ...bookmarks.map((bookmark) =>
        menuRow({
          content: [
            icon('fas fa-bookmark'),
            cipherOf('frame-menu-title', bookmark.title),
            cipherOf('frame-menu-detail', hostname(bookmark.url)),
          ],
          removeLabel: bookmarksList.dataset.remove,
          onOpen: () => {
            navigate(active, bookmark.url);
            closeMenus();
          },
          onRemove: () => {
            bookmarksMenu.focus();
            bookmarks = toggleBookmark(bookmarks, bookmark);
            saveBookmarks();
            renderBookmarks();
            favBookmarks();
          },
        })
      )
    );
    bookmarksEmpty.hidden = bookmarks.length > 0;
  };

  const navigationGetter =
    Object.getOwnPropertyDescriptor(window, 'navigation')?.get ??
    Object.getOwnPropertyDescriptor(Window.prototype, 'navigation')?.get;
  const navigationOf = (tab) => {
    try {
      return navigationGetter?.call(tab.iframe.contentWindow) ?? null;
    } catch {
      return null;
    }
  };

  const traverse = (back) => {
    if (!active) return;
    const navigation = navigationOf(active);
    if (!navigation) return back ? active.frame.back() : active.frame.forward();
    if (!(back ? navigation.canGoBack : navigation.canGoForward)) return;
    const result = back ? navigation.back() : navigation.forward();
    result.committed.catch(() => {});
    result.finished.catch(() => {});
  };

  byId('omnibar-back').addEventListener('click', () => traverse(true));
  byId('omnibar-forward').addEventListener('click', () => traverse(false));
  byId('omnibar-reload').addEventListener('click', () => {
    if (!active) return;
    setLoading(active, true);
    active.frame.reload();
  });

  let hidden = false;
  toggle.addEventListener('click', () => {
    hidden = !hidden;
    omnibar.classList.toggle('omnibar-hidden', hidden);
    document.documentElement.classList.toggle('au-oh', hidden);
    toggle.classList.toggle('omnibar-s', hidden);
    toggle.firstElementChild.className = `fas fa-chevron-${hidden ? 'down' : 'up'}`;
    (hidden ? document.body : omnibar).appendChild(toggle);
    toggle.title = homoglyphText(hidden ? 'Show Bar' : 'Hide Bar');
  });

  byId('bookmarks-button').addEventListener('focus', renderBookmarks);
  bookmarksMenu.addEventListener('click', (event) => {
    if (
      !event.target.closest('.settings-content') ||
      event.target.closest('.close-settings-btn')
    )
      closeMenus();
  });
  tabList.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step || !active) return;
    event.preventDefault();
    const next = tabs[(tabs.indexOf(active) + step + tabs.length) % tabs.length];
    activate(next);
    next.open.focus();
  });
  setInterval(() => {
    for (const tab of tabs) syncChip(tab);
    outlineNow();
  }, 2000);
  /* aurora-theme.js fires this when the icon style (Off / Duotone / Outline) changes */
  window.addEventListener('au-tint', () => {
    for (const tab of tabs) syncChip(tab);
    if (audioBox) paintAudio();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenus();
  });

  newTabButton.addEventListener('click', () => {
    if (!bundle || tabs.length >= maxTabs) return;
    activate(createTab(''));
    omniInput.focus();
  });

  // Aurora tabs panel: shortcut icons ask for a site to open in a new tab.
  // Clicks that arrive before the engine is ready are kept and replayed in start().
  const pendingOpen = [];
  const openSite = (url) => {
    if (!active.url || tabs.length >= maxTabs) return navigate(active, url);
    activate(createTab(''));
    navigate(active, url);
  };
  window.addEventListener('au-open', (event) => {
    const url = webUrl(event.detail);
    if (!url) return;
    if (!bundle || !active) { pendingOpen.push(url); return; }
    openSite(url);
  });

  bookmarkToggle.addEventListener('click', () => {
    const url = webUrl(active?.url);
    if (!url) return;
    bookmarks = toggleBookmark(bookmarks, { url, title: titleOf(active) });
    saveBookmarks();
    favBookmarks();
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== bookmarksKey) return;
    bookmarks = parseBookmarks(event.newValue);
    favBookmarks();
  });

  const keyboard = navigator.keyboard;
  const syncEscapeLock = () => {
    if (!keyboard?.lock) return;
    if (document.fullscreenElement) keyboard.lock(['Escape']).catch(() => {});
    else keyboard.unlock?.();
  };
  document.addEventListener('fullscreenchange', syncEscapeLock);
  window.addEventListener('focus', syncEscapeLock);

  /* tab access for the extension engine (aurora-extensions.js) */
  const tabById = (id) => tabs.find((t) => t.id === id);
  const tabInfo = (t) => ({
    id: t.id, windowId: 1, index: tabs.indexOf(t), url: t.url || '', title: titleOf(t) || '',
    active: t === active, status: t.loading ? 'loading' : 'complete', audible: Boolean(t.audible), muted: Boolean(t.muted),
  });
  const tabEvent = (type, t) => window.dispatchEvent(new CustomEvent('au-tab', { detail: { type, id: t.id } }));
  window.$auTabs = {
    all: () => tabs.map(tabInfo),
    info: (id) => { const t = tabById(id); return t ? tabInfo(t) : null; },
    activeId: () => active?.id ?? null,
    idOfWindow: (win) => {
      for (const t of tabs) {
        const w = t.iframe.contentWindow;
        let x = win;
        for (let i = 0; x && i < 8; i++) {
          if (x === w) return t.id;
          if (x === x.parent) break;
          x = x.parent;
        }
      }
      return null;
    },
    win: (id) => tabById(id)?.iframe.contentWindow ?? null,
    open: (url, makeActive = true) => {
      if (!bundle || tabs.length >= maxTabs) return null;
      const t = createTab('');
      if (makeActive) { activate(t); window.dispatchEvent(new CustomEvent('au-site-shown')); }
      navigate(t, url);
      return t.id;
    },
    navigate: (id, url) => { const t = tabById(id); if (t) navigate(t, url); },
    close: (id) => { const t = tabById(id); if (t) closeTab(t); },
    reload: (id) => { try { tabById(id)?.iframe.contentWindow.location.reload(); } catch {} },
    back: (id) => { try { tabById(id)?.iframe.contentWindow.history.back(); } catch {} },
    forward: (id) => { try { tabById(id)?.iframe.contentWindow.history.forward(); } catch {} },
    activate: (id) => { const t = tabById(id); if (t) { activate(t); window.dispatchEvent(new CustomEvent('au-site-shown')); } },
    frameEl: (id) => tabById(id)?.iframe ?? null,
    isFloat: (id) => Boolean(tabById(id)?.floating),
    /* put a floating window's tab back as an ordinary tab, without switching to it */
    unfloat: (id) => { const t = tabById(id); if (t) setFloat(t, false); },
    /* open an address straight into a floating window */
    openFloat: (input) => {
      if (!bundle || !window.auFloat || !window.auFloat.enabled() || tabs.length >= maxTabs) return null;
      const url = webUrl(input);
      if (!url) return null;
      const t = createTab('');
      navigate(t, url);
      if (!setFloat(t, true)) { activate(t); window.dispatchEvent(new CustomEvent('au-site-shown')); }
      return t.id;
    },
    /* turn an open tab into a floating window (the one in front is replaced by another tab) */
    floatTab: (id) => {
      const t = tabById(id ?? active?.id);
      if (!t || t.floating || !t.url || !window.auFloat || !window.auFloat.enabled()) return null;
      const wasActive = t === active;
      if (wasActive) {
        const other = tabs.find((x) => x !== t && !x.floating);
        if (!other && tabs.length >= maxTabs) return null;
        activate(other ?? createTab(''));
      }
      if (!setFloat(t, true) && wasActive) activate(t);
      return t.id;
    },
  };

  const buildUrl = route('assets/js/frame.js');
  const checkBuild = () =>
    fetch(buildUrl, { method: 'HEAD', cache: 'no-store' }).then(
      (response) => (response.status >= 500 ? 'down' : response.ok ? 'same' : 'changed'),
      () => 'down'
    );
  const watchServer = async () => {
    const state = await checkBuild();
    if (state === 'changed' || (state === 'same' && restarting))
      return location.reload();
    if (state === 'down' && !restarting) {
      restarting = true;
      restartDismissed = false;
      if (loaderText?.dataset.restarting)
        loaderText.textContent = loaderText.dataset.restarting;
      syncLoader();
    }
    setTimeout(watchServer, restarting ? 2000 : 30000);
  };
  // Optional: no restart prompt and no watcher reloads while offline.
  if (!values.development && restartPrompt())
    checkBuild().then((state) => {
      if (state === 'same') setTimeout(watchServer, 30000);
    });
  loaderDismiss()?.addEventListener('click', () => {
    restartDismissed = true;
    syncLoader();
  });

  const start = async () => {
    bundle = window.$invisiScramjet;
    // give the extension engine a moment to load, so the first tab gets it too
    await Promise.race([window.$auExtReady, new Promise((resolve) => setTimeout(resolve, 5000))]);
    const session = parseSession(read(sessionStorage, sessionKey));
    const opened = proxiedFrameUrl(read(localStorage, openKey));
    forget(localStorage, openKey);
    const first = container.getElementById('frame');
    if (session.urls.length) {
      session.urls.forEach((url, index) => createTab(url, index ? undefined : first));
      activate(tabs[session.active]);
      if (opened && tabs.length < maxTabs) activate(createTab(opened));
      else if (opened) navigate(active, opened);
    } else {
      activate(createTab(opened ?? '', first));
    }
    // Tell the Aurora tab panel whether a site was requested (otherwise Home shows).
    window.$auSite = Boolean(opened);
    window.$auReady = true;
    window.dispatchEvent(new CustomEvent('au-started', { detail: { site: Boolean(opened) } }));
    // replay any button the person pressed while the engine was still loading
    const queued = pendingOpen.splice(0);
    if (queued.length) {
      queued.slice(-1).forEach((url) => openSite(url));
      window.dispatchEvent(new CustomEvent('au-site-shown'));
    }
  };

  if (window.$invisiScramjet?.ready) start();
  else window.addEventListener('s-ready', start, { once: true });
})();
