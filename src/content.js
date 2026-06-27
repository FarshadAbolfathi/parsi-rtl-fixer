/**
 * RastChin – Content Script
 *
 * Detects Persian/Arabic text blocks and applies RTL direction, font, and
 * typography settings. Observes dynamic mutations (chat UIs, SPAs, etc.).
 */

(function () {
  'use strict';

  // ─── Constants ────────────────────────────────────────────────────────────

  // Use explicit \u escapes (safer than embedding raw Unicode chars in source)
  // Ranges: Arabic/Persian main block + Extended Arabic A/B + Arabic Presentation Forms
  const PERSIAN_RE = /[؀-ۿﭐ-﷿ﹰ-﻿]/g;

  // Block-level and inline containers we may style
  const BLOCK_TAGS = new Set([
    'p', 'div', 'section', 'article', 'aside', 'main', 'header', 'footer',
    'nav', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'td', 'th',
    'blockquote', 'pre', 'label', 'figcaption', 'caption', 'legend',
    'dt', 'dd', 'summary', 'details', 'span', 'a', 'button', 'strong',
    'em', 'b', 'i', 'mark', 'cite', 'q'
  ]);

  // Elements whose internals we never touch
  const SKIP_TAGS = new Set([
    'script', 'style', 'link', 'meta', 'noscript', 'template',
    'code', 'kbd', 'samp', 'var', 'math', 'svg', 'img',
    'input', 'select', 'iframe', 'object', 'embed'
  ]);

  // ─── State ────────────────────────────────────────────────────────────────

  let settings = null;
  let isEnabled = false;
  let observer = null;
  let debounceTimer = null;
  // Accumulates elements across MutationObserver callbacks before debounce fires
  const pendingElements = new Set();

  // ─── Helpers ──────────────────────────────────────────────────────────────

  function currentDomain() {
    return window.location.hostname.replace(/^www\./, '');
  }

  function persianRatio(text) {
    const clean = text.replace(/\s+/g, '');
    if (clean.length === 0) return 0;
    const matches = clean.match(PERSIAN_RE);
    return matches ? matches.length / clean.length : 0;
  }

  /** Direct TEXT_NODE children only (ignores child element text). */
  function directText(el) {
    let t = '';
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) t += node.textContent;
    }
    return t;
  }

  function fontStack() {
    return `"${settings.font || 'Vazirmatn'}", "Tahoma", "Arial", sans-serif`;
  }

  // ─── Font injection ────────────────────────────────────────────────────────

  function injectFonts() {
    if (document.getElementById('rastchin-fonts')) return;

    const builtIn = [
      { name: 'Vazirmatn', path: 'fonts/Vazirmatn/Vazirmatn-Regular.woff2' },
      { name: 'Sahel',     path: 'fonts/Sahel/Sahel.woff2'                 },
      { name: 'Samim',     path: 'fonts/Samim/Samim.woff2'                 },
      { name: 'Shabnam',   path: 'fonts/Shabnam/Shabnam.woff2'             }
    ];

    let css = builtIn.map(f => `
      @font-face {
        font-family: '${f.name}';
        src: url('${chrome.runtime.getURL(f.path)}') format('woff2');
        font-weight: 400;
        font-style: normal;
        font-display: swap;
      }`).join('\n');

    // Custom (user-uploaded) fonts stored as data URLs
    for (const cf of (settings.customFonts || [])) {
      css += `
      @font-face {
        font-family: '${cf.name}';
        src: url('${cf.dataUrl}');
        font-weight: 400;
        font-style: normal;
        font-display: swap;
      }`;
    }

    const style = document.createElement('style');
    style.id = 'rastchin-fonts';
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  }

  // ─── Styling ───────────────────────────────────────────────────────────────

  function applyStyles(el) {
    // Override both CSS and HTML dir attribute (e.g. claude.ai sets dir="auto" or dir="ltr")
    el.setAttribute('dir', 'rtl');
    el.style.setProperty('direction',    'rtl',         'important');
    el.style.setProperty('text-align',   'right',       'important');
    el.style.setProperty('font-family',  fontStack(),   'important');
    el.style.setProperty('line-height',  String(settings.lineHeight || 1.8), 'important');

    if (settings.fontSize)
      el.style.setProperty('font-size', settings.fontSize + 'px', 'important');
    if (settings.wordSpacing !== 0)
      el.style.setProperty('word-spacing', settings.wordSpacing + 'px', 'important');
    if (settings.letterSpacing !== 0)
      el.style.setProperty('letter-spacing', settings.letterSpacing + 'px', 'important');

    el.dataset.rastchin = 'true';
  }

  function removeStyles(el) {
    // Restore original dir attribute if we changed it
    if (el.dataset.rastchinOrigDir !== undefined) {
      if (el.dataset.rastchinOrigDir === '') {
        el.removeAttribute('dir');
      } else {
        el.setAttribute('dir', el.dataset.rastchinOrigDir);
      }
      delete el.dataset.rastchinOrigDir;
    }
    el.style.removeProperty('direction');
    el.style.removeProperty('text-align');
    el.style.removeProperty('font-family');
    el.style.removeProperty('line-height');
    el.style.removeProperty('font-size');
    el.style.removeProperty('word-spacing');
    el.style.removeProperty('letter-spacing');
    delete el.dataset.rastchin;
  }

  function removeAllStyles() {
    document.querySelectorAll('[data-rastchin]').forEach(removeStyles);
  }

  // ─── Detection & processing ───────────────────────────────────────────────

  const threshold = () => (settings.threshold || 40) / 100;

  function shouldRTL(el) {
    const direct = directText(el).trim();
    // Prefer direct text; fall back to full textContent for wrapper elements
    const text = direct.length >= 4 ? direct : el.textContent.trim();
    if (text.length < 3) return false;
    return persianRatio(text) >= threshold();
  }

  function processElement(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return;
    const tag = el.tagName.toLowerCase();
    if (SKIP_TAGS.has(tag)) return;

    if (BLOCK_TAGS.has(tag)) {
      if (shouldRTL(el)) {
        // Save original dir attribute before we change it
        if (el.dataset.rastchin !== 'true' && !el.dataset.rastchinOrigDir) {
          el.dataset.rastchinOrigDir = el.getAttribute('dir') || '';
        }
        applyStyles(el);
      } else if (el.dataset.rastchin === 'true') {
        // Content changed and is no longer Persian – remove our styles
        removeStyles(el);
      }
    }

    for (const child of el.children) {
      processElement(child);
    }
  }

  function processAll() {
    if (!isEnabled || !document.body) return;
    processElement(document.body);
  }

  // ─── MutationObserver ──────────────────────────────────────────────────────
  // IMPORTANT: We accumulate elements across callbacks into pendingElements BEFORE
  // the debounce fires. This prevents losing mutations when many fire in quick succession
  // (e.g. streaming chat responses that inject text node by node).

  function flushPending() {
    for (const el of pendingElements) {
      processElement(el);
    }
    pendingElements.clear();
  }

  function startObserver() {
    if (observer) observer.disconnect();

    observer = new MutationObserver((mutations) => {
      if (!isEnabled) return;

      // Accumulate affected elements (don't wait for debounce to collect them)
      for (const m of mutations) {
        if (m.type === 'childList') {
          for (const node of m.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE) {
              pendingElements.add(node);
            } else if (node.nodeType === Node.TEXT_NODE && node.parentElement) {
              pendingElements.add(node.parentElement);
            }
          }
        } else if (m.type === 'characterData' && m.target.parentElement) {
          pendingElements.add(m.target.parentElement);
        }
      }

      // Debounce the actual DOM styling work
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(flushPending, 60);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  function stopObserver() {
    if (observer) { observer.disconnect(); observer = null; }
    clearTimeout(debounceTimer);
    pendingElements.clear();
  }

  // ─── Domain logic ──────────────────────────────────────────────────────────

  function domainConfig() {
    const domain = currentDomain();
    return (settings.whitelist || {})[domain] || null;
  }

  function resolveEnabled() {
    const mode = settings.mode || 'auto';
    if (mode === 'off') return false;
    const cfg = domainConfig();
    if (mode === 'auto') return !cfg || cfg.enabled !== false;
    return cfg && cfg.enabled !== false;
  }

  function applyDomainOverrides() {
    const cfg = domainConfig();
    if (!cfg || !cfg.overrides) return;
    const ov = cfg.overrides;
    if (ov.font)                         settings.font         = ov.font;
    if (ov.fontSize)                     settings.fontSize     = ov.fontSize;
    if (ov.lineHeight)                   settings.lineHeight   = ov.lineHeight;
    if (ov.wordSpacing   !== undefined)  settings.wordSpacing  = ov.wordSpacing;
    if (ov.letterSpacing !== undefined)  settings.letterSpacing = ov.letterSpacing;
  }

  // ─── Initialisation ────────────────────────────────────────────────────────

  function enable() {
    isEnabled = true;
    injectFonts();
    if (document.body) {
      processAll();
      startObserver();
    } else {
      document.addEventListener('DOMContentLoaded', () => {
        processAll();
        startObserver();
      }, { once: true });
    }
  }

  function disable() {
    isEnabled = false;
    stopObserver();
    removeAllStyles();
  }

  async function loadSettingsAndInit() {
    // customFonts are stored in local (too large for sync's 8 KB/item limit)
    const [syncData, localData] = await Promise.all([
      new Promise((res) => chrome.storage.sync.get(null, res)),
      new Promise((res) => chrome.storage.local.get('customFonts', res))
    ]);
    settings = {
      mode: 'auto', font: 'Vazirmatn', fontSize: 16,
      lineHeight: 1.8, wordSpacing: 0, letterSpacing: 0,
      threshold: 40, whitelist: {},
      ...syncData,
      customFonts: localData.customFonts || []
    };
    applyDomainOverrides();
  }

  async function init() {
    await loadSettingsAndInit();
    if (resolveEnabled()) enable();
  }

  // ─── Message handling ──────────────────────────────────────────────────────

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    switch (msg.type) {

      case 'GET_STATUS':
        sendResponse({
          domain: currentDomain(),
          isEnabled,
          mode: settings.mode,
          font: settings.font,
          fontSize: settings.fontSize,
          lineHeight: settings.lineHeight,
          wordSpacing: settings.wordSpacing,
          letterSpacing: settings.letterSpacing,
          threshold: settings.threshold,
          domainConfig: domainConfig()
        });
        break;

      case 'SETTINGS_UPDATED': {
        settings = { ...settings, ...msg.settings };

        const nowEnabled = resolveEnabled();
        if (nowEnabled && !isEnabled) {
          enable();
        } else if (!nowEnabled && isEnabled) {
          disable();
        } else if (nowEnabled) {
          // Re-apply with updated typography
          removeAllStyles();
          injectFonts();
          processAll();
        }
        sendResponse({ ok: true });
        break;
      }

      case 'REPROCESS':
        if (isEnabled) { removeAllStyles(); processAll(); }
        sendResponse({ ok: true });
        break;
    }

    return true;
  });

  // ─── Boot ──────────────────────────────────────────────────────────────────

  init();

})();
