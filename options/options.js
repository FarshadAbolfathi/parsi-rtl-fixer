/**
 * RastChin – Options Page Logic
 *
 * Manages global settings, domain whitelist, and custom fonts.
 */
'use strict';

const BUILTIN_FONTS = [
  { name: 'Vazirmatn', preview: 'وزیرمتن – متن فارسی',  meta: 'OFL – rastikerdar/vazirmatn' },
  { name: 'Sahel',     preview: 'ساحل – متن فارسی',      meta: 'OFL – rastikerdar/sahel-font' },
  { name: 'Samim',     preview: 'صمیم – متن فارسی',      meta: 'OFL – rastikerdar/samim-font' },
  { name: 'Shabnam',   preview: 'شبنم – متن فارسی',      meta: 'OFL – rastikerdar/shabnam-font' }
];

// ─── State ────────────────────────────────────────────────────────────────
let settings = {};
let editingDomain = null;
let pendingFontFile = null;

// ─── Helpers ──────────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id);

function allFonts() {
  return [...BUILTIN_FONTS.map(f => f.name), ...(settings.customFonts || []).map(f => f.name)];
}

function showSaveMsg(id, text = '✓ ذخیره شد', duration = 2000) {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.classList.add('visible');
  setTimeout(() => el.classList.remove('visible'), duration);
}

// ─── Tab navigation ───────────────────────────────────────────────────────

document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', (e) => {
    e.preventDefault();
    const tabId = item.dataset.tab;

    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    item.classList.add('active');

    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    $('tab-' + tabId).classList.add('active');
  });
});

// ─── Populate font selects ─────────────────────────────────────────────────

function populateFontSelects() {
  const fonts = allFonts();
  ['gSelFont', 'ovFont'].forEach(id => {
    const sel = $(id);
    if (!sel) return;
    sel.innerHTML = '';
    fonts.forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      sel.appendChild(opt);
    });
  });
}

// ─── General settings tab ─────────────────────────────────────────────────

function bindSlider(sliderId, valueId, decimals = 0) {
  const slider = $(sliderId);
  const valEl  = $(valueId);
  slider.addEventListener('input', () => {
    valEl.textContent = parseFloat(slider.value).toFixed(decimals);
    updateGlobalPreview();
  });
}

function updateGlobalPreview() {
  const preview = $('gPreview');
  if (!preview) return;
  const font = $('gSelFont').value;
  const size = $('gFontSize').value;
  const lh   = $('gLineHeight').value;
  const ws   = $('gWordSpacing').value;
  const ls   = $('gLetterSpacing').value;

  preview.style.fontFamily    = `"${font}", Tahoma, Arial, sans-serif`;
  preview.style.fontSize      = size + 'px';
  preview.style.lineHeight    = lh;
  preview.style.wordSpacing   = ws + 'px';
  preview.style.letterSpacing = ls + 'px';
}

function renderGeneralTab() {
  // Mode
  const modeRadio = document.querySelector(`input[name="mode"][value="${settings.mode || 'auto'}"]`);
  if (modeRadio) modeRadio.checked = true;

  // Typography
  $('gFontSize').value      = settings.fontSize      || 16;
  $('gLineHeight').value    = settings.lineHeight    || 1.8;
  $('gWordSpacing').value   = settings.wordSpacing   || 0;
  $('gLetterSpacing').value = settings.letterSpacing || 0;
  $('gThreshold').value     = settings.threshold     || 40;

  $('gValFontSize').textContent      = settings.fontSize      || 16;
  $('gValLineHeight').textContent    = (settings.lineHeight    || 1.8).toFixed(1);
  $('gValWordSpacing').textContent   = settings.wordSpacing   || 0;
  $('gValLetterSpacing').textContent = (settings.letterSpacing || 0).toFixed(1);
  $('gValThreshold').textContent     = settings.threshold     || 40;

  if ($('gSelFont').value !== settings.font) $('gSelFont').value = settings.font || 'Vazirmatn';

  updateGlobalPreview();
}

$('gSelFont').addEventListener('change', updateGlobalPreview);

bindSlider('gFontSize',      'gValFontSize',      0);
bindSlider('gLineHeight',    'gValLineHeight',     1);
bindSlider('gWordSpacing',   'gValWordSpacing',    0);
bindSlider('gLetterSpacing', 'gValLetterSpacing',  1);
bindSlider('gThreshold',     'gValThreshold',      0);

$('btnSaveGeneral').addEventListener('click', async () => {
  const modeEl = document.querySelector('input[name="mode"]:checked');
  const newSettings = {
    ...settings,
    mode:          modeEl ? modeEl.value : 'auto',
    font:          $('gSelFont').value,
    fontSize:      Number($('gFontSize').value),
    lineHeight:    Number($('gLineHeight').value),
    wordSpacing:   Number($('gWordSpacing').value),
    letterSpacing: Number($('gLetterSpacing').value),
    threshold:     Number($('gThreshold').value)
  };

  await saveSettings(newSettings);
  // Notify all content scripts
  await notifyAllTabs();
  showSaveMsg('saveMsg');
});

// ─── Domains tab ──────────────────────────────────────────────────────────

function renderDomainList() {
  const container = $('domainList');
  const whitelist = settings.whitelist || {};
  const domains = Object.keys(whitelist);

  if (domains.length === 0) {
    container.innerHTML = '<p class="empty-msg">هنوز دامنه‌ای اضافه نشده است.</p>';
    return;
  }

  container.innerHTML = '';
  domains.forEach(domain => {
    const cfg = whitelist[domain];
    const div = document.createElement('div');
    div.className = 'domain-item';
    div.dataset.domain = domain;

    const hasOverrides = cfg.overrides && Object.keys(cfg.overrides).length > 0;

    div.innerHTML = `
      <span class="domain-name">${escapeHtml(domain)}</span>
      <div class="domain-actions">
        ${hasOverrides ? '<span class="font-item-meta" style="color:#2563eb">🔧 override</span>' : ''}
        <label class="toggle-sm">
          <input type="checkbox" class="domain-toggle" ${cfg.enabled !== false ? 'checked' : ''}>
          <div class="toggle-sm-track"></div>
        </label>
        <button class="btn btn-ghost btn-sm domain-edit" title="تنظیمات اختصاصی">ویرایش</button>
        <button class="btn btn-danger btn-sm domain-delete" title="حذف">حذف</button>
      </div>`;

    // Toggle
    div.querySelector('.domain-toggle').addEventListener('change', async (e) => {
      settings.whitelist[domain].enabled = e.target.checked;
      await saveSettings(settings);
      await notifyAllTabs();
    });

    // Edit overrides
    div.querySelector('.domain-edit').addEventListener('click', () => {
      showOverridePanel(domain);
    });

    // Delete
    div.querySelector('.domain-delete').addEventListener('click', async () => {
      if (!confirm(`دامنه «${domain}» حذف شود؟`)) return;
      delete settings.whitelist[domain];
      await saveSettings(settings);
      renderDomainList();
    });

    container.appendChild(div);
  });
}

$('btnAddDomain').addEventListener('click', async () => {
  const raw = $('inpNewDomain').value.trim().replace(/^https?:\/\//, '').split('/')[0];
  if (!raw) return;
  const domain = raw.replace(/^www\./, '');

  if (!settings.whitelist) settings.whitelist = {};
  if (!settings.whitelist[domain]) {
    settings.whitelist[domain] = { enabled: true, overrides: {} };
  }

  await saveSettings(settings);
  renderDomainList();
  $('inpNewDomain').value = '';
});

$('inpNewDomain').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('btnAddDomain').click();
});

// ─── Domain override panel ────────────────────────────────────────────────

function showOverridePanel(domain) {
  editingDomain = domain;
  $('ovDomainName').textContent = domain;

  const cfg = settings.whitelist[domain] || {};
  const ov  = cfg.overrides || {};

  $('ovFont').value        = ov.font        || settings.font        || 'Vazirmatn';
  $('ovFontSize').value    = ov.fontSize    || settings.fontSize    || 16;
  $('ovLineHeight').value  = ov.lineHeight  || settings.lineHeight  || 1.8;

  $('ovValFontSize').textContent   = $('ovFontSize').value;
  $('ovValLineHeight').textContent = parseFloat($('ovLineHeight').value).toFixed(1);

  $('overridePanel').style.display = 'block';
  $('overridePanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

$('ovFontSize').addEventListener('input', () => {
  $('ovValFontSize').textContent = $('ovFontSize').value;
});
$('ovLineHeight').addEventListener('input', () => {
  $('ovValLineHeight').textContent = parseFloat($('ovLineHeight').value).toFixed(1);
});

$('btnSaveOverride').addEventListener('click', async () => {
  if (!editingDomain) return;
  if (!settings.whitelist[editingDomain]) {
    settings.whitelist[editingDomain] = { enabled: true, overrides: {} };
  }
  settings.whitelist[editingDomain].overrides = {
    font:       $('ovFont').value,
    fontSize:   Number($('ovFontSize').value),
    lineHeight: Number($('ovLineHeight').value)
  };
  await saveSettings(settings);
  renderDomainList();
  $('overridePanel').style.display = 'none';
  editingDomain = null;
});

$('btnClearOverride').addEventListener('click', async () => {
  if (!editingDomain || !settings.whitelist[editingDomain]) return;
  settings.whitelist[editingDomain].overrides = {};
  await saveSettings(settings);
  renderDomainList();
  $('overridePanel').style.display = 'none';
  editingDomain = null;
});

$('btnCancelOverride').addEventListener('click', () => {
  $('overridePanel').style.display = 'none';
  editingDomain = null;
});

// ─── Fonts tab ────────────────────────────────────────────────────────────

function renderBuiltinFonts() {
  const container = $('builtinFonts');
  container.innerHTML = '';
  BUILTIN_FONTS.forEach(f => {
    const div = document.createElement('div');
    div.className = 'font-item';
    div.innerHTML = `
      <div class="font-item-info">
        <span class="font-item-name">${f.name}</span>
        <span class="font-item-preview" style="font-family:'${f.name}',Tahoma">${f.preview}</span>
        <span class="font-item-meta">${f.meta}</span>
      </div>
      <span class="font-item-meta" style="color:#16a34a">✓ داخلی</span>`;
    container.appendChild(div);
  });
}

function renderCustomFonts() {
  const container = $('customFontList');
  const customs = settings.customFonts || [];
  if (customs.length === 0) {
    container.innerHTML = '<p class="empty-msg">هنوز فونت سفارشی اضافه نشده.</p>';
    return;
  }
  container.innerHTML = '';
  customs.forEach((cf, i) => {
    const div = document.createElement('div');
    div.className = 'font-item';
    div.innerHTML = `
      <div class="font-item-info">
        <span class="font-item-name">${escapeHtml(cf.name)}</span>
        <span class="font-item-preview" style="font-family:'${escapeHtml(cf.name)}',Tahoma">
          متن نمونه – ${escapeHtml(cf.name)}
        </span>
        <span class="font-item-meta">فونت سفارشی</span>
      </div>
      <button class="btn btn-danger btn-sm" data-idx="${i}">حذف</button>`;
    div.querySelector('button').addEventListener('click', async () => {
      settings.customFonts.splice(i, 1);
      await saveSettings(settings); // also updates local storage
      populateFontSelects();
      renderCustomFonts();
    });
    container.appendChild(div);
  });
}

// Font file upload via drag-and-drop or click
const uploadArea = $('uploadArea');
const fontFileInput = $('fontFileInput');

uploadArea.addEventListener('click', () => fontFileInput.click());
uploadArea.addEventListener('dragover', (e) => {
  e.preventDefault();
  uploadArea.classList.add('drag-over');
});
uploadArea.addEventListener('dragleave', () => uploadArea.classList.remove('drag-over'));
uploadArea.addEventListener('drop', (e) => {
  e.preventDefault();
  uploadArea.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file) handleFontFile(file);
});
fontFileInput.addEventListener('change', () => {
  if (fontFileInput.files[0]) handleFontFile(fontFileInput.files[0]);
});

function handleFontFile(file) {
  const allowed = ['woff2', 'woff', 'ttf', 'otf'];
  const ext = file.name.split('.').pop().toLowerCase();
  if (!allowed.includes(ext)) {
    $('fontUploadStatus').textContent = 'فرمت پشتیبانی‌نشده. لطفاً woff2، woff، ttf یا otf انتخاب کنید.';
    return;
  }
  pendingFontFile = file;
  // Auto-fill name from filename
  const guessedName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' ');
  if (!$('inpFontName').value) {
    $('inpFontName').value = guessedName;
  }
  $('fontUploadStatus').textContent = `✓ فایل انتخاب شد: ${file.name}`;
}

$('btnAddFont').addEventListener('click', async () => {
  const name = $('inpFontName').value.trim();
  if (!name) {
    $('fontUploadStatus').textContent = 'لطفاً نام فونت را وارد کنید.';
    return;
  }
  if (!pendingFontFile) {
    $('fontUploadStatus').textContent = 'لطفاً ابتدا فایل فونت را انتخاب کنید.';
    return;
  }

  $('fontUploadStatus').textContent = 'در حال ذخیره...';
  $('btnAddFont').disabled = true;

  try {
    const dataUrl = await readFileAsDataURL(pendingFontFile);

    if (!settings.customFonts) settings.customFonts = [];
    settings.customFonts = settings.customFonts.filter(f => f.name !== name);
    settings.customFonts.push({ name, dataUrl });

    await saveSettings(settings);
    populateFontSelects();
    renderCustomFonts();

    pendingFontFile = null;
    $('inpFontName').value = '';
    fontFileInput.value = '';
    $('fontUploadStatus').textContent = `✓ فونت «${name}» با موفقیت اضافه شد.`;
  } catch (err) {
    $('fontUploadStatus').textContent = `خطا: ${err.message}`;
  } finally {
    $('btnAddFont').disabled = false;
  }
});

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ─── Persistence & Messaging ──────────────────────────────────────────────

// customFonts (large dataUrls) → chrome.storage.local (10 MB limit)
// Everything else                → chrome.storage.sync  (100 KB limit)
function saveSettings(newSettings) {
  settings = newSettings;
  const { customFonts, ...syncPart } = newSettings;
  return Promise.all([
    new Promise((res, rej) => {
      chrome.storage.sync.set(syncPart, () => {
        if (chrome.runtime.lastError) rej(new Error(chrome.runtime.lastError.message));
        else res();
      });
    }),
    new Promise((res, rej) => {
      chrome.storage.local.set({ customFonts: customFonts || [] }, () => {
        if (chrome.runtime.lastError) rej(new Error(chrome.runtime.lastError.message));
        else res();
      });
    })
  ]);
}

async function notifyAllTabs() {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (!tab.url || tab.url.startsWith('chrome://')) continue;
    chrome.tabs.sendMessage(tab.id, {
      type: 'SETTINGS_UPDATED',
      settings
    }).catch(() => {});
  }
}

// ─── Utilities ────────────────────────────────────────────────────────────

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ─── Init ─────────────────────────────────────────────────────────────────

async function init() {
  // Load sync settings (no customFonts here – they're too big for sync)
  const syncData = await new Promise((res) =>
    chrome.storage.sync.get(null, (data) => res(data))
  );
  // Load customFonts from local storage (up to 10 MB, no per-item limit)
  const localData = await new Promise((res) =>
    chrome.storage.local.get('customFonts', (data) => res(data))
  );

  settings = {
    mode: 'auto', font: 'Vazirmatn', fontSize: 16,
    lineHeight: 1.8, wordSpacing: 0, letterSpacing: 0,
    threshold: 40, whitelist: {},
    ...syncData,
    customFonts: localData.customFonts || []
  };

  populateFontSelects();
  renderGeneralTab();
  renderDomainList();
  renderBuiltinFonts();
  renderCustomFonts();
}

init().catch(console.error);
