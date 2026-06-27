# Changelog – RastChin / راست‌چین

All notable changes to this project will be documented in this file.

## [1.0.0] – 2024-06

### Added
- Automatic Persian/Arabic text detection using Unicode ranges U+0600–U+06FF, U+FB50–U+FDFF, U+FE70–U+FEFF
- Three operating modes: Auto (all sites), Whitelist (user-selected sites), Off
- Per-domain enable/disable toggle with persistent whitelist
- Per-domain typography overrides (font, size, line-height)
- MutationObserver for dynamic content (chat UIs, SPAs like claude.ai, ChatGPT)
- Support for contenteditable elements
- Four bundled OFL fonts: Vazirmatn, Sahel, Samim, Shabnam
- Custom font upload (woff2, woff, ttf, otf) stored as data URLs in chrome.storage
- Popup UI: RTL Persian interface with live typography preview
- Options page: global settings, domain list management, font management
- Settings sync across devices via chrome.storage.sync
- Custom icon (SVG + PNG 16/32/48/128)
- Manifest V3 compliant (no background page, service worker only)
- Bilingual README (Persian primary, English summary)
