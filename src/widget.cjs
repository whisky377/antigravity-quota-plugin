// Antigravity Quota Badge. Gemini icon attribution is in THIRD_PARTY_NOTICES.md.
;(function installLocalQuotaBadge() {
  const { app } = require('electron');
  const { readFile } = require('node:fs/promises');
  const { homedir } = require('node:os');
  const { join } = require('node:path');
  const { getLocalHubWindows, getHubWebContents } = require('./utils');
  const { getLsPort } = require('./languageServer');
  const { WINDOW_ORIGIN } = require('./constants');
  const snapshotFile = join(process.env.ANTIGRAVITY_GEMINI_DIR || join(homedir(), '.gemini'),
    'antigravity', 'sidecar_data', 'quota-badge', 'quota-status.json');

  function renderQuotaBadge(snapshot, expectedOrigin) {
    if (location.origin !== expectedOrigin || !document.body) return;
    const id = 'agy-local-quota-badge';
    let host = document.getElementById(id);
    const settings = Array.from(document.querySelectorAll('button,a,[role="button"],[role="menuitem"]')).find((element) => {
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height || rect.left > Math.min(350, innerWidth / 2) ||
          rect.top < innerHeight - 175 || rect.bottom > innerHeight + 2) return false;
      return [element.getAttribute('aria-label'), element.title, element.getAttribute('data-testid'), element.textContent]
        .some((text) => /^(?:设置|settings(?:settings|设置)?|settings-button|sidebar-settings-button)$/i.test((text || '').replace(/\s/g, '')));
    });
    if (!settings) {
      if (host) host.hidden = true;
      return;
    }

    if (!host) {
      host = document.createElement('div');
      host.id = id;
      host.style.cssText = 'position:fixed;z-index:50';
      const shadow = host.attachShadow({ mode: 'open' });
      shadow.innerHTML = '<style>'
        + ':host{font:12px system-ui,sans-serif;color-scheme:light dark;color:CanvasText}'
        + ':host([hidden]),[hidden]{display:none!important}'
        + "button{--quota-current:0%;display:grid;place-items:center;width:34px;height:34px;box-sizing:border-box;margin:0;padding:2.6px;border-radius:50%;border:0;background:conic-gradient(#9ccfff var(--quota-current),color-mix(in srgb,CanvasText 11%,Canvas) 0);cursor:pointer}.gemini-face{width:100%;height:100%;border-radius:50%;display:grid;place-items:center;background:Canvas;pointer-events:none}.quota-gemini{display:block;width:21px;height:21px;pointer-events:none}"
        + 'button:is(:hover,[aria-expanded=true]) .gemini-face{background:color-mix(in srgb,CanvasText 7%,Canvas)}'
        + 'button:focus-visible{outline:2px solid #7d9df5;outline-offset:2px}'
        + ".summary{position:absolute;bottom:37px;left:0;width:min(300px,calc(100vw - 24px));max-height:calc(100vh - 105px);overflow:auto;box-sizing:border-box;padding:14px;border-radius:15px;background:Canvas;border:1px solid color-mix(in srgb,CanvasText 15%,Canvas);box-shadow:0 12px 34px #0004}"
        + "h2,h3,p{margin:0}h2{font-size:14px;letter-spacing:.02em}h3{font-size:12px;margin:11px 0 6px}"
        + ".rings{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}"
        + ".entry{display:flex;align-items:center;flex-direction:column;gap:4px;text-align:center;min-width:0;padding:9px 4px;border:1px solid color-mix(in srgb,CanvasText 10%,Canvas);border-radius:12px;background:color-mix(in srgb,CanvasText 3%,Canvas);font-variant-numeric:tabular-nums}"
        + ".ring{--ring-accent:#9ccfff;--ring-track:color-mix(in srgb,CanvasText 11%,Canvas);width:64px;height:64px;flex:none;aspect-ratio:1;position:relative}.ring svg{display:block;width:100%;height:100%;overflow:visible;shape-rendering:geometricPrecision}.ring circle{fill:none;stroke-width:5.5px}.ring .track{stroke:var(--ring-track)}.ring .arc{stroke:var(--ring-accent);stroke-linecap:round;transform:rotate(-90deg);transform-origin:center}"
        + ".ring.weekly{--ring-accent:#c6b5fa}.ring strong{display:grid;position:absolute;inset:0;place-items:center;font-size:16px;color:CanvasText;pointer-events:none}"
        + ".period{font-weight:600}.hint,time{color:color-mix(in srgb,CanvasText 68%,Canvas)}.hint{margin-top:6px}"
        + "time{font-size:10px;line-height:1.3;white-space:nowrap}"
        + "</style><button type=\"button\" aria-controls=\"quota-summary\" aria-expanded=\"false\" aria-label=\"查看模型剩余额度\" title=\"查看模型剩余额度\"><span class=\"gemini-face\"><svg aria-hidden=\"true\" focusable=\"false\" class=\"quota-gemini\" height=\"1em\" style=\"flex:none;line-height:1\" viewBox=\"0 0 24 24\" width=\"1em\" xmlns=\"http://www.w3.org/2000/svg\"><title>Gemini</title><path d=\"M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z\" fill=\"#3186FF\"></path><path d=\"M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z\" fill=\"url(#lobe-icons-gemini-0-_R_0_)\"></path><path d=\"M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z\" fill=\"url(#lobe-icons-gemini-1-_R_0_)\"></path><path d=\"M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z\" fill=\"url(#lobe-icons-gemini-2-_R_0_)\"></path><defs><linearGradient gradientUnits=\"userSpaceOnUse\" id=\"lobe-icons-gemini-0-_R_0_\" x1=\"7\" x2=\"11\" y1=\"15.5\" y2=\"12\"><stop stop-color=\"#08B962\"></stop><stop offset=\"1\" stop-color=\"#08B962\" stop-opacity=\"0\"></stop></linearGradient><linearGradient gradientUnits=\"userSpaceOnUse\" id=\"lobe-icons-gemini-1-_R_0_\" x1=\"8\" x2=\"11.5\" y1=\"5.5\" y2=\"11\"><stop stop-color=\"#F94543\"></stop><stop offset=\"1\" stop-color=\"#F94543\" stop-opacity=\"0\"></stop></linearGradient><linearGradient gradientUnits=\"userSpaceOnUse\" id=\"lobe-icons-gemini-2-_R_0_\" x1=\"3.5\" x2=\"17.5\" y1=\"13.5\" y2=\"12\"><stop stop-color=\"#FABC12\"></stop><stop offset=\".46\" stop-color=\"#FABC12\" stop-opacity=\"0\"></stop></linearGradient></defs></svg></span></button>"
        + '<section class="summary" id="quota-summary" aria-label="额度" hidden><h2>额度</h2><div class="values"></div></section>';
      document.body.appendChild(host);
      const button = shadow.querySelector('button');
      const summary = shadow.querySelector('.summary');
      function setOpen(open) {
        summary.hidden = !open;
        button.setAttribute('aria-expanded', String(open));
      }
      button.addEventListener('click', () => setOpen(summary.hidden));
      document.addEventListener('pointerdown', (event) => {
        if (!summary.hidden && !event.composedPath().includes(host)) setOpen(false);
      }, true);
      shadow.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !summary.hidden) {
          event.stopPropagation();
          setOpen(false);
          button.focus();
        }
      });
    }
    const rect = settings.getBoundingClientRect();
    host.hidden = false;
    host.style.left = Math.max(8, Math.min(rect.left, innerWidth - 276)) + 'px';
    host.style.bottom = Math.max(5, innerHeight - rect.top + 6) + 'px';
    const values = host.shadowRoot.querySelector('.values');
    const stale = snapshot && Date.now() - snapshot.updatedAt > 125000;
    const dataKey = snapshot ? String(snapshot.updatedAt) + (stale ? '-stale' : '') : 'empty';
    if (values.dataset.state === dataKey) return;
    values.dataset.state = dataKey;
    const trigger = host.shadowRoot.querySelector('button');
    const gemini = snapshot?.groups.find(group => /gemini/i.test(group.label));
    const current = gemini?.buckets.find(bucket => bucket.window === '5h');
    const ready = !stale && current && Number.isFinite(current.percent);
    const quotaPercent = ready ? Math.max(0, Math.min(100, Math.round(current.percent))) : 0;
    const label = ready ? 'Gemini 5 小时剩余 ' + quotaPercent + '%' : '等待 Gemini 5 小时额度同步';
    trigger.style.setProperty('--quota-current', quotaPercent + '%');
    trigger.title = label;
    trigger.setAttribute('aria-description', label);
    values.replaceChildren();
    function append(parent, tag, text, cssClass) {
      const element = document.createElement(tag);
      if (text) element.textContent = text;
      if (cssClass) element.className = cssClass;
      parent.appendChild(element);
      return element;
    }
    if (!snapshot) {
      append(values, 'p', '正在等待额度刷新…', 'hint');
      return;
    }
    if (stale) append(values, 'p', '以下为上次同步的额度', 'hint');
    const resetFormatter = new Intl.DateTimeFormat('zh-CN', {
      weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false
    });
    const modelLabels = { 'Gemini Models': 'Gemini', 'Claude and GPT models': 'Claude 和 GPT' };
    for (const group of snapshot.groups) {
      append(values, 'h3', Object.hasOwn(modelLabels, group.label) ? modelLabels[group.label] : group.label);
      const rings = append(values, 'div', '', 'rings');
      for (const bucket of group.buckets) {
        const tile = append(rings, 'div', '', 'entry');
        const label = bucket.window === '5h' ? '5 小时' : bucket.window === 'weekly' ? '每周' : bucket.label;
        const amount = Math.max(0, Math.min(100, Math.round(bucket.percent)));
        const ring = append(tile, 'div', '', bucket.window === 'weekly' ? 'ring weekly' : 'ring');
        const ns = 'http://www.w3.org/2000/svg';
        const dial = document.createElementNS(ns, 'svg');
        dial.setAttribute('viewBox', '0 0 64 64');
        dial.setAttribute('aria-hidden', 'true');
        for (const kind of ['track', 'arc']) {
          if (kind === 'arc' && amount === 0) continue;
          const circle = document.createElementNS(ns, 'circle');
          circle.setAttribute('class', kind);
          circle.setAttribute('cx', '32');
          circle.setAttribute('cy', '32');
          circle.setAttribute('r', '28');
          if (kind === 'arc' && amount < 100) {
            circle.setAttribute('pathLength', '100');
            circle.setAttribute('stroke-dasharray', amount + ' 100');
          }
          dial.appendChild(circle);
        }
        ring.appendChild(dial);
        ring.setAttribute('role', 'meter');
        ring.setAttribute('aria-label', group.label + ' ' + label + ' 剩余额度');
        ring.setAttribute('aria-valuemin', '0');
        ring.setAttribute('aria-valuemax', '100');
        ring.setAttribute('aria-valuenow', String(amount));
        const numerals = append(ring, 'strong', amount + '%');
        numerals.setAttribute('aria-hidden', 'true');
        append(tile, 'span', label, 'period');
        if (bucket.resetAt !== null) {
          const time = append(tile, 'time', '重置 ' + resetFormatter.format(bucket.resetAt));
          time.dateTime = new Date(bucket.resetAt).toISOString();
        }
      }
    }
  }

  async function readSnapshot() {
    try {
      const raw = await readFile(snapshotFile, 'utf8');
      if (raw.length > 131072) return null;
      const data = JSON.parse(raw);
      if (data.source !== 'quota-badge' || !Number.isFinite(data.updatedAt) || !Array.isArray(data.groups)) return null;
      const rank = (bucket) => bucket.window === '5h' ? 0 : bucket.window === 'weekly' ? 1 : 2;
      const groups = data.groups.slice(0, 10).filter(group => group && Array.isArray(group.buckets)).map(group => ({
        label: String(group.label || '').slice(0, 100),
        buckets: group.buckets.slice(0, 12).filter(bucket => bucket && Number.isFinite(bucket.percent)).map(bucket => ({
          label: String(bucket.label || '').slice(0, 100), window: String(bucket.window || ''),
          percent: Math.max(0, Math.min(100, bucket.percent)),
          resetAt: Number.isFinite(bucket.resetAt) && Math.abs(bucket.resetAt) <= 8640000000000000 ? bucket.resetAt : null
        })).sort((a, b) => rank(a) - rank(b))
      })).filter(group => group.buckets.length > 0);
      return groups.length ? { updatedAt: data.updatedAt, groups } : null;
    } catch { return null; }
  }

  let busy = false;
  async function updateQuotaBadge() {
    if (busy) return;
    const port = getLsPort();
    if (!(port > 0)) return;
    busy = true;
    try {
      const origin = new URL(WINDOW_ORIGIN + ':' + port).origin;
      const contents = getLocalHubWindows().map(getHubWebContents).filter((wc) => {
        if (!wc || wc.isDestroyed() || wc.isLoadingMainFrame()) return false;
        try { return new URL(wc.getURL()).origin === origin; } catch { return false; }
      });
      if (!contents.length) return;
      const snapshot = await readSnapshot();
      const code = '(' + renderQuotaBadge.toString() + ')(' + JSON.stringify(snapshot) + ',' + JSON.stringify(origin) + ')';
      await Promise.allSettled(contents.map(wc => wc.executeJavaScript(code)));
    } catch { /* The Hub can close or navigate while the badge is refreshing. */ }
    finally { busy = false; }
  }

  app.whenReady().then(() => {
    void updateQuotaBadge();
    const interval = setInterval(updateQuotaBadge, 1500);
    interval.unref();
    app.once('before-quit', () => clearInterval(interval));
  });
})();
