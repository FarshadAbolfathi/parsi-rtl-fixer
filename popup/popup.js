/**
 * RastChin – Popup Logic
 *
 * Loads current settings, shows per-domain status, and lets the user
 * change mode / typography and save changes.
 */
'use strict';

// ─── Built-in fonts (shown in selector) ──────────────────────────────────
const BUILTIN_FONTS = ['Vazirmatn', 'Sahel', 'Samim', 'Shabnam'];

const MODE_HINTS = {
  auto:      'فعال روی همه سایت‌ها (به جز استثناها)',
  whitelist: 'فقط روی سایت‌هایی که شما مشخص کرده‌اید',
  off:       'افزونه کاملاً غیرفعال است'
};

// ─── DOM refs ─────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);

const ui = {
  lblDomain:        $('lblDomain'),
  lblStatus:        $('lblStatus'),
  tabAuto:          $('tabAuto'),
  tabWhitelist:     $('tabWhitelist'),
  tabOff:           $('tabOff'),
  modeHint:         $('modeHint'),
  toggleDomain:     $('toggleDomain'),
  btnAddRemove:     $('btnAddRemove'),
  selFont:          $('selFont'),
  rngFontSize:      $('rngFontSize'),
  rngLineHeight:    $('rngLineHeight'),
  rngWordSpacing:   $('rngWordSpacing'),
  rngLetterSpacing: $('rngLetterSpacing'),
  valFontSize:      $('valFontSize'),
  valLineHeight:    $('valLineHeight'),
  valWordSpacing:   $('valWordSpacing'),
  valLetterSpacing: $('valLetterSpacing'),
  preview:          $('preview'),
  btnSave:          $('btnSave'),
  btnOptions:       $('btnOptions')
};

// ─── State ────────────────────────────────────────────────────────────────
let currentSettings = {};
let currentTab = null;
let currentDomain = '';
let contentScriptStatus = null;

// ─── Utilities ────────────────────────────────────────────────────────────

function stripWWW(host) {
  return host.replace(/^www\./, '');
}

function updateStatusBadge(isEnabled, mode) {
  ui.lblStatus.className = 'status-badge';
  if (!isEnabled || mode === 'off') {
    ui.lblStatus.textContent = 'غیرفعال';
    ui.lblStatus.classList.add('status-off');
  } else if (mode === 'auto') {
    ui.lblStatus.textContent = 'خودکار';
    ui.lblStatus.classList.add('status-auto');
  } else {
    ui.lblStatus.textContent = 'فعال';
    ui.lblStatus.classList.add('status-active');
  }
}

function setModeTab(mode) {
  document.querySelectorAll('.mode-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });
  ui.modeHint.textContent = MODE_HINTS[mode] || '';
}

function populateFontSelector() {
  ui.selFont.innerHTML = '';
  const allFonts = [...BUILTIN_FONTS, ...(currentSettings.customFonts || []).map(f => f.name)];
  allFonts.forEach(name => {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name;
    ui.selFont.appendChild(opt);
  });
}

function readFormValues() {
  return {
    mode:          currentSettings.mode,
    font:          ui.selFont.value,
    fontSize:      Number(ui.rngFontSize.value),
    lineHeight:    Number(ui.rngLineHeight.value),
    wordSpacing:   Number(ui.rngWordSpacing.value),
    letterSpacing: Number(ui.rngLetterSpacing.value)
  };
}

function applyToPreview() {
  const font   = ui.selFont.value;
  const size   = ui.rngFontSize.value;
  const lh     = ui.rngLineHeight.value;
  const ws     = ui.rngWordSpacing.value;
  const ls     = ui.rngLetterSpacing.value;

  ui.preview.style.fontFamily    = `"${font}", Tahoma, Arial, sans-serif`;
  ui.preview.style.fontSize      = size + 'px';
  ui.preview.style.lineHeight    = lh;
  ui.preview.style.wordSpacing   = ws + 'px';
  ui.preview.style.letterSpacing = ls + 'px';
}

function syncSliderLabels() {
  ui.valFontSize.textContent      = ui.rngFontSize.value;
  ui.valLineHeight.textContent    = parseFloat(ui.rngLineHeight.value).toFixed(1);
  ui.valWordSpacing.textContent   = ui.rngWordSpacing.value;
  ui.valLetterSpacing.textContent = parseFloat(ui.rngLetterSpacing.value).toFixed(1);
  applyToPreview();
}

function renderDomainToggle() {
  const wl = currentSettings.whitelist || {};
  const cfg = wl[currentDomain];
  const inList = !!cfg;
  const enabled = !cfg || cfg.enabled !== false;

  ui.toggleDomain.checked = enabled;
  ui.btnAddRemove.textContent = inList ? 'حذف از لیست' : 'افزودن به لیست';
  ui.btnAddRemove.className = inList
    ? 'btn btn-outline btn-sm mt-4'
    : 'btn btn-outline btn-sm mt-4';
}

// ─── Messaging ────────────────────────────────────────────────────────────

function sendToContent(payload) {
  if (!currentTab) return Promise.resolve(null);
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(currentTab.id, payload, (response) => {
      if (chrome.runtime.lastError) resolve(null);
      else resolve(response);
    });
  });
}

// ─── Load & Render ────────────────────────────────────────────────────────

async function init() {
  // Get active tab
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTab = tab;

  if (tab && tab.url) {
    try {
      currentDomain = stripWWW(new URL(tab.url).hostname);
    } catch (_) {
      currentDomain = '';
    }
  }

  ui.lblDomain.textContent = currentDomain || '(صفحه داخلی)';

  // Load sync settings + customFonts from local (fonts are too large for sync)
  const [syncData, localData] = await Promise.all([
    new Promise((res) => chrome.storage.sync.get(null, res)),
    new Promise((res) => chrome.storage.local.get('customFonts', res))
  ]);
  currentSettings = {
    mode: 'auto', font: 'Vazirmatn', fontSize: 16,
    lineHeight: 1.8, wordSpacing: 0, letterSpacing: 0,
    threshold: 40, whitelist: {},
    ...syncData,
    customFonts: localData.customFonts || []
  };

  // Try to get live status from content script
  contentScriptStatus = await sendToContent({ type: 'GET_STATUS' });

  // Populate font list
  populateFontSelector();

  // Render mode
  setModeTab(currentSettings.mode);

  // Populate typography controls
  ui.selFont.value            = currentSettings.font          || 'Vazirmatn';
  ui.rngFontSize.value        = currentSettings.fontSize      || 16;
  ui.rngLineHeight.value      = currentSettings.lineHeight    || 1.8;
  ui.rngWordSpacing.value     = currentSettings.wordSpacing   || 0;
  ui.rngLetterSpacing.value   = currentSettings.letterSpacing || 0;

  syncSliderLabels();
  renderDomainToggle();

  // Status badge
  const isEnabled = contentScriptStatus ? contentScriptStatus.isEnabled
    : (currentSettings.mode !== 'off');
  updateStatusBadge(isEnabled, currentSettings.mode);
}

// ─── Event Handlers ───────────────────────────────────────────────────────

// Mode tabs
document.querySelectorAll('.mode-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    currentSettings.mode = btn.dataset.mode;
    setModeTab(btn.dataset.mode);
    updateStatusBadge(btn.dataset.mode !== 'off', btn.dataset.mode);
  });
});

// Sliders
[ui.rngFontSize, ui.rngLineHeight, ui.rngWordSpacing, ui.rngLetterSpacing].forEach(el => {
  el.addEventListener('input', syncSliderLabels);
});
ui.selFont.addEventListener('change', syncSliderLabels);

// Domain toggle
ui.toggleDomain.addEventListener('change', () => {
  const wl = currentSettings.whitelist || {};
  if (!wl[currentDomain]) {
    wl[currentDomain] = { enabled: ui.toggleDomain.checked, overrides: {} };
  } else {
    wl[currentDomain].enabled = ui.toggleDomain.checked;
  }
  currentSettings.whitelist = wl;
  renderDomainToggle();
});

// Add/remove domain
ui.btnAddRemove.addEventListener('click', () => {
  const wl = currentSettings.whitelist || {};
  if (wl[currentDomain]) {
    delete wl[currentDomain];
  } else {
    wl[currentDomain] = { enabled: true, overrides: {} };
  }
  currentSettings.whitelist = wl;
  renderDomainToggle();
});

// Save button
ui.btnSave.addEventListener('click', async () => {
  const values = readFormValues();
  const newSettings = { ...currentSettings, ...values };

  // Persist: sync for settings, local for customFonts (too large for sync's 8 KB limit)
  const { customFonts, ...syncPart } = newSettings;
  await Promise.all([
    new Promise((res) => chrome.storage.sync.set(syncPart, res)),
    new Promise((res) => chrome.storage.local.set({ customFonts: customFonts || [] }, res))
  ]);

  // Notify content script on current tab
  await sendToContent({ type: 'SETTINGS_UPDATED', settings: newSettings });

  // Visual feedback
  ui.btnSave.textContent = '✓ ذخیره شد';
  ui.btnSave.style.background = '#16a34a';
  setTimeout(() => {
    ui.btnSave.textContent = 'ذخیره و اعمال';
    ui.btnSave.style.background = '';
  }, 1500);
});

// Options page
ui.btnOptions.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

// ─── Boot ─────────────────────────────────────────────────────────────────
init().catch(console.error);
