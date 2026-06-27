<div dir="rtl">

# راست‌چین (RastChin)

**افزونه کروم برای راست‌چین‌کردن خودکار متن فارسی**

بسیاری از سایت‌ها متون فارسی را به‌اشتباه چپ‌چین (LTR) نمایش می‌دهند. **راست‌چین** این مشکل را با تشخیص هوشمند کاراکترهای فارسی/عربی و اعمال خودکار `direction: rtl` و فونت مناسب برطرف می‌کند.

---

## ✨ قابلیت‌ها

- **تشخیص خودکار**: بلوک‌هایی که بیش از ۴۰٪ کاراکتر فارسی/عربی دارند به‌صورت خودکار راست‌چین می‌شوند
- **پشتیبانی از محتوای داینامیک**: با `MutationObserver` رابط‌های چت (claude.ai، ChatGPT و غیره)، SPA‌ها و عناصر `contenteditable` پوشش داده می‌شوند
- **سه مود کار**:
  - 🟢 **خودکار**: روی همه سایت‌ها (پیش‌فرض)
  - 🟡 **لیست سفید**: فقط سایت‌هایی که کاربر اضافه کرده
  - 🔴 **خاموش**: افزونه کاملاً غیرفعال
- **مدیریت per-domain**: فعال/غیرفعال کردن افزونه برای هر دامنه + تنظیمات اختصاصی (override)
- **تنظیمات تایپوگرافی**: فونت، اندازه، فاصله خطوط، فاصله کلمات/حروف با اسلایدر و پیش‌نمایش زنده
- **فونت‌های OFL داخلی**: Vazirmatn، Sahel، Samim، Shabnam
- **فونت دلخواه**: آپلود فونت‌های شخصی (woff2، woff، ttf، otf)
- **سینک تنظیمات**: ذخیره‌سازی با `chrome.storage.sync` – بین دستگاه‌ها همگام‌سازی می‌شود
- **Manifest V3**: سازگار با آخرین استانداردهای Chrome Extension

---

## 📸 اسکرین‌شات

| پوپ‌آپ | صفحه تنظیمات |
|--------|-------------|
| _(screenshot-popup.png)_ | _(screenshot-options.png)_ |

---

## 🚀 نصب (بدون نیاز به Build)

### روش: Load unpacked

1. **این مخزن را کلون یا دانلود کنید:**
   ```bash
   git clone https://github.com/farshadabolfathi/parsi-rtl-fixer.git
   ```
   یا ZIP را دانلود و از حالت فشرده خارج کنید.

2. **Chrome را باز کنید** و به آدرس زیر بروید:
   ```
   chrome://extensions
   ```

3. **Developer mode** را از گوشه بالا-راست فعال کنید.

4. روی **Load unpacked** کلیک کنید.

5. **پوشه پروژه** را (که `manifest.json` در ریشه آن است) انتخاب کنید.

6. افزونه نصب شد! آیکون آن در نوار ابزار ظاهر می‌شود.

---

## 📖 راهنمای استفاده

### مود خودکار (پیش‌فرض)
هیچ کاری لازم نیست! افزونه روی همه سایت‌ها فعال است و بلوک‌های فارسی را خودکار شناسایی و راست‌چین می‌کند.

برای غیرفعال کردن روی یک سایت خاص:
- آیکون افزونه را در نوار ابزار کلیک کنید
- تاگل **«این سایت»** را خاموش کنید

### مود لیست سفید
1. از پوپ‌آپ یا صفحه تنظیمات، مود را به **«لیست»** تغییر دهید
2. در بخش **«این سایت»** روی **«افزودن به لیست»** کلیک کنید
3. یا در Options → **مدیریت دامنه‌ها** دامنه دلخواه را وارد کنید

### مود خاموش
مود را به **«خاموش»** تغییر دهید تا افزونه کاملاً غیرفعال شود.

### افزودن فونت دلخواه
1. Options → **فونت‌ها** را باز کنید
2. فایل فونت (.woff2 / .woff / .ttf / .otf) را drag & drop کنید یا کلیک کنید
3. نام فونت را وارد کنید و **«افزودن فونت»** را بزنید
4. حالا فونت در لیست انتخاب فونت ظاهر می‌شود

### تنظیمات اختصاصی per-domain
1. Options → **مدیریت دامنه‌ها**
2. کنار هر دامنه روی **«ویرایش»** کلیک کنید
3. فونت، اندازه و فاصله خطوط خاص این دامنه را تنظیم کنید
4. **«ذخیره»** را بزنید

---

## 📁 ساختار پروژه

```
rastchin/
├── manifest.json          # Manifest V3
├── README.md
├── LICENSE                # MIT (code) + note on OFL (fonts)
├── CHANGELOG.md
├── .gitignore
│
├── src/
│   ├── content.js         # Content script (detection + styling + MutationObserver)
│   └── background.js      # Service worker (defaults on install)
│
├── popup/
│   ├── popup.html         # RTL Persian popup UI
│   ├── popup.css
│   └── popup.js
│
├── options/
│   ├── options.html       # Full options page
│   ├── options.css
│   └── options.js
│
├── icons/
│   ├── icon.svg           # Master SVG icon
│   ├── icon16.png
│   ├── icon32.png
│   ├── icon48.png
│   └── icon128.png
│
└── fonts/
    ├── Vazirmatn/
    │   ├── Vazirmatn-Regular.woff2
    │   └── OFL.txt
    ├── Sahel/
    │   ├── Sahel.woff2
    │   └── OFL.txt
    ├── Samim/
    │   ├── Samim.woff2
    │   └── OFL.txt
    └── Shabnam/
        ├── Shabnam.woff2
        └── OFL.txt
```

---

## 🤝 مشارکت (Contributing)

Pull Request‌ها و Issue‌ها خوش‌آمد هستند.

1. Fork کنید
2. شاخه جدید بسازید: `git checkout -b feature/my-feature`
3. تغییرات را commit کنید: `git commit -m "Add my feature"`
4. Push کنید: `git push origin feature/my-feature`
5. Pull Request بازکنید

---

## 📄 لایسنس‌ها

- **کد افزونه**: [MIT License](LICENSE)
- **فونت‌ها**: SIL Open Font License 1.1 – فایل OFL.txt در کنار هر فونت

### Credits فونت‌ها
همه فونت‌ها ساخته **رسول رستی‌کردار** هستند:
- [Vazirmatn](https://github.com/rastikerdar/vazirmatn)
- [Sahel](https://github.com/rastikerdar/sahel-font)
- [Samim](https://github.com/rastikerdar/samim-font)
- [Shabnam](https://github.com/rastikerdar/shabnam-font)

</div>

---

## English Summary

**RastChin** is a Chrome extension (Manifest V3) that automatically detects Persian/Arabic text on web pages and applies `direction: rtl`, `text-align: right`, and a Persian font — fixing incorrectly left-to-right rendered Persian content.

### Features
- Auto-detects Persian text using Unicode ranges `U+0600–U+06FF`, `U+FB50–U+FDFF`, `U+FE70–U+FEFF`
- MutationObserver support for dynamic content (chat UIs, SPAs)
- Three modes: Auto / Whitelist / Off
- Per-domain overrides
- Typography controls: font, size, line-height, word-spacing, letter-spacing
- Bundled OFL fonts: Vazirmatn, Sahel, Samim, Shabnam
- Custom font upload
- Settings synced via `chrome.storage.sync`

### Installation
1. Clone this repo
2. Go to `chrome://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked** and select this folder

No build step required. Pure vanilla JavaScript.
