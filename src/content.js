/**
 * RastChin – Content Script
 *
 * Detects Persian/Arabic text blocks and applies RTL direction, font, and
 * typography settings. Observes dynamic mutations (chat UIs, SPAs, etc.).
 */

(function () {
  'use strict';

  // ─── Constants ────────────────────────────────────────────────────────────

  // Unicode ranges: Arabic/Persian main block + Extended Arabic A/B + Arabic Presentation Forms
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
  const processedSet = new WeakSet(); // tracks already-styled elements

  // ─── Helpers ──────────────────────────────────────────────────────────────

  function currentDomain() {
    return window.location.hostname.replace(/^www\./, '');
  }

  /**
   * Count Persian characters vs. total non-whitespace characters.
   * Returns a ratio in [0, 1].
   */
  function persianRatio(text) {
    const clean = text.replace(/\s+/g, '');
    if (clean.length === 0) return 0;
    const matches = clean.match(PERSIAN_RE);
    return matches ? matches.length / clean.length : 0;
  }

  /**
   * Collect direct text (TEXT_NODEs only, no child elements) of an element.
   */
  function directText(el) {
    let t = '';
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) t += node.textContent;
    }
    return t;
  }

  function fontStack() {
    const name = settings.font || 'Vazirmatn';
    return `"${name}", "Tahoma", "Arial", sans-serif`;
  }

  // ─── Font injection ────────────────────────────────────────────────────────

  function injectFonts() {
    if (document.getElementById('rastchin-fonts')) return;

    const builtIn = [
      { name: 'Vazirmatn', path: 'fonts/Vazirmatn/Vazirmatn-Regular.woff2' },
      { name: 'Sahel',     path: 'fonts/Sahel/Sahel.woff2'               },
      { name: 'Samim',     path: 'fonts/Samim/Samim.woff2'               },
      { name: 'Shabnam',   path: 'fonts/Shabnam/Shabnam.woff2'           }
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
    const customs = settings.customFonts || [];
    for (const cf of customs) {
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
    el.style.setProperty('direction',      'rtl',                'important');
    el.style.setProperty('text-align',     'right',              'important');
    el.style.setProperty('font-family',    fontStack(),          'important');
    el.style.setProperty('line-height',    String(settings.lineHeight || 1.8), 'important');

    if (settings.fontSize)
      el.style.setProperty('font-size', settings.fontSize + 'px', 'important');
    if (settings.wordSpacing !== 0)
      el.style.setProperty('word-spacing', settings.wordSpacing + 'px', 'important');
    if (settings.letterSpacing !== 0)
      el.style.setProperty('letter-spacing', settings.letterSpacing + 'px', 'important');

    el.dataset.rastchin = 'true';
    processedSet.add(el);
  }

  function removeStyles(el) {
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

  /**
   * Decide whether to RTL-ify an element.
   * Prefers direct text content; falls back to full textContent when very short.
   */
  function shouldRTL(el) {
    const direct = directText(el).trim();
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
        applyStyles(el);
      }
    }

    // Always recurse into children
    for (const child of el.children) {
      processElement(child);
    }
  }

  function processAll() {
    if (!isEnabled || !document.body) return;
    processElement(document.body);
  }

  // ─── MutationObserver ──────────────────────────────────────────────────────

  function startObserver() {
    if (observer) observer.disconnect();

    observer = new MutationObserver((mutations) => {
      if (!isEnabled) return;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        for (const m of mutations) {
          if (m.type === 'childList') {
            for (const node of m.addedNodes) {
              if (node.nodeType === Node.ELEMENT_NODE) {
                processElement(node);
              } else if (node.nodeType === Node.TEXT_NODE && node.parentElement) {
                // Re-check parent when text is injected
                const parent = node.parentElement;
                const tag = parent.tagName.toLowerCase();
                if (!SKIP_TAGS.has(tag) && BLOCK_TAGS.has(tag) && shouldRTL(parent)) {
                  applyStyles(parent);
                }
              }
            }
          } else if (m.type === 'characterData' && m.target.parentElement) {
            const parent = m.target.parentElement;
            const tag = parent.tagName.toLowerCase();
            if (!SKIP_TAGS.has(tag) && BLOCK_TAGS.has(tag)) {
              if (shouldRTL(parent)) {
                applyStyles(parent);
              } else if (parent.dataset.rastchin) {
                removeStyles(parent);
              }
            }
          }
        }
      }, 60);
    });

    if (document.body) {
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true
      });
    }
  }

  function stopObserver() {
    if (observer) { observer.disconnect(); observer = null; }
    clearTimeout(debounceTimer);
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

    if (mode === 'auto') {
      // Enabled everywhere unless explicitly disabled for this domain
      return !cfg || cfg.enabled !== false;
    }

    // whitelist mode: only enabled if domain is explicitly whitelisted
    return cfg && cfg.enabled !== false;
  }

  /** Apply domain-level overrides on top of global settings. */
  function applyDomainOverrides() {
    const cfg = domainConfig();
    if (!cfg || !cfg.overrides) return;
    const ov = cfg.overrides;
    if (ov.font)         settings.font         = ov.font;
    if (ov.fontSize)     settings.fontSize     = ov.fontSize;
    if (ov.lineHeight)   settings.lineHeight   = ov.lineHeight;
    if (ov.wordSpacing   !== undefined) settings.wordSpacing   = ov.wordSpacing;
    if (ov.letterSpacing !== undefined) settings.letterSpacing = ov.letterSpacing;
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
    return new Promise((resolve) => {
      chrome.storage.sync.get(null, (data) => {
        settings = {
          mode: 'auto',
          font: 'Vazirmatn',
          fontSize: 16,
          lineHeight: 1.8,
          wordSpacing: 0,
          letterSpacing: 0,
          threshold: 40,
          whitelist: {},
          customFonts: [],
          ...data
        };
        applyDomainOverrides();
        resolve();
      });
    });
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
        // Merge new settings
        const prev = { ...settings };
        settings = { ...settings, ...msg.settings };

        const nowEnabled = resolveEnabled();

        if (nowEnabled && !isEnabled) {
          enable();
        } else if (!nowEnabled && isEnabled) {
          disable();
        } else if (nowEnabled) {
          // Re-apply with updated typography
          removeAllStyles();
          injectFonts();        // may add custom font definitions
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

    return true; // keep channel open for async responses
  });

  // ─── Boot ──────────────────────────────────────────────────────────────────

  init();

})();
