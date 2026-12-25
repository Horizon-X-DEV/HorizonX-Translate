# HorizonX Translate

A clean, distraction-free online translator for everyday text. HorizonX Translate lets you type or paste text, pick a language, and read the result side by side, directly in your browser.

## Live Demo

https://horizon-x-dev.github.io/HorizonX-Translate/

## Features

- **Side-by-side translation workspace** — source panel and result panel displayed together.
- **Auto language detection** — detect the source language from your text, with a `Detected: …` note shown under the result.
- **22 languages** — English, Indonesian, Arabic, Chinese (Simplified), Chinese (Traditional), Dutch, French, German, Hindi, Italian, Japanese, Korean, Malay, Polish, Portuguese, Russian, Spanish, Swedish, Thai, Turkish, Ukrainian, and Vietnamese.
- **Language swap** — swap source and target languages; if a translation exists, the result is moved into the input.
- **Long text support** — text up to 5,000 characters is split into API-safe chunks on newline, word, and character boundaries, then reassembled in the original order with progress feedback (`Translating part X of Y…`).
- **Copy and clear** — copy the translation to the clipboard (with a legacy fallback when the Clipboard API is unavailable) and clear the input or result separately.
- **Keyboard shortcut** — `Ctrl+Enter` (`Cmd+Enter` on macOS) starts a translation.
- **Custom language selector** — accessible listbox with arrow keys, `Home`, `End`, `Enter`/`Space`, `Escape`, and type-to-jump by first letter.
- **Dark / light theme** — toggle in the header, saved in `localStorage`, and follows the system preference by default.
- **Clear error states** — friendly messages for quota limits, timeouts, network problems, unsupported language pairs, same-language selection, overly long text, and empty results, with a retry action where applicable.
- **Responsive and accessible** — adaptive layout, skip link, `aria-live` result region, and `prefers-reduced-motion` support.
- **No backend, no API key, no account, no tracking.**

## Technologies Used

- HTML5
- CSS3 (custom properties, responsive media queries, `prefers-color-scheme`, `prefers-reduced-motion`)
- Vanilla JavaScript (no frameworks, no build step)
- [MyMemory Translation API](https://mymemory.translated.net) for machine translation
- Google Fonts (Manrope)

## API Information

HorizonX Translate calls the public MyMemory Translation API directly from the browser:

```
GET https://api.mymemory.translated.net/get?q=<text>&langpair=<source>|<target>&mt=1
```

- No API key is required for anonymous use.
- `Auto detect` is sent to the API as `Autodetect`.
- The API accepts a query limit of 500 characters; the app splits text at 480 characters to leave a margin.
- Anonymous usage is subject to MyMemory's shared daily quota (5,000 characters per day per IP). When the quota is exhausted, the app shows a `Daily translation limit reached` message.
- Requests time out after 20 seconds.

Usage limits and terms are defined by MyMemory: https://mymemory.translated.net

## Project Structure

```
HorizonX-Translate/
├── index.html     # Markup, inline SVG icon sprite, page structure
├── style.css      # Theme tokens, layout, components, responsive rules
├── script.js      # UI logic, language selector, MyMemory API integration
├── .gitignore     # Local and temporary files ignored by Git
└── README.md      # Project documentation
```

## Getting Started

No installation, dependencies, or build step are required. The project consists of static files.

### Option 1 — Open locally

Download or clone the repository, then open `index.html` in a modern browser.

### Option 2 — Serve locally

```bash
git clone https://github.com/HorizonX-DEV/HorizonX-Translate.git
cd HorizonX-Translate
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser. A local server is recommended because the Clipboard API and the translation request behave most reliably over `http://localhost` or `https`.

## How to Use

1. Select the source language (or keep `Auto detect`) and the target language.
2. Type or paste text into the left panel. The character counter tracks the 5,000-character limit.
3. Press **Translate** (or `Ctrl+Enter` / `Cmd+Enter`) and wait for the result on the right.
4. Use **Copy** to copy the translation, **Clear** to reset either panel, or the swap button to reverse the languages.

## License

No license file is currently included in this repository, so no license terms are specified. All rights are reserved by the author unless a license is added. If you intend to reuse this project, please contact the repository owner.
