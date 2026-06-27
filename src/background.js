/**
 * RastChin – Background Service Worker
 * Handles extension lifecycle: default settings on install, badge management.
 */

const DEFAULT_SETTINGS = {
  mode: 'auto',          // 'auto' | 'whitelist' | 'off'
  font: 'Vazirmatn',
  fontSize: 16,
  lineHeight: 1.8,
  wordSpacing: 0,
  letterSpacing: 0,
  threshold: 40,         // % of Persian chars required to trigger RTL
  whitelist: {},         // { 'example.com': { enabled: true, overrides: {} } }
  customFonts: []        // [{ name, dataUrl }] – user-uploaded fonts
};

// Set defaults on first install
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') {
    chrome.storage.sync.set(DEFAULT_SETTINGS);
  }
});

// Relay messages that popup/options send to the active tab's content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'RELAY_TO_TAB' && message.tabId) {
    chrome.tabs.sendMessage(message.tabId, message.payload, (response) => {
      if (chrome.runtime.lastError) {
        sendResponse({ error: chrome.runtime.lastError.message });
      } else {
        sendResponse(response);
      }
    });
    return true; // async
  }
});
