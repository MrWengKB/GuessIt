# Guess It!

A clean, family-friendly web word and phrase guessing game built with vanilla HTML, CSS, and JavaScript — zero build steps and zero backend required.

Instead of drawing a hangman figure, wrong letter guesses fill a row of **10 empty tiles**. Players see the category upfront, can play single words or multi-word phrases, and can guess the full answer at any time with **no penalty**.

- **Play online:** https://guessit.mrwengkb.com
- **Teacher Studio:** https://guessit.mrwengkb.com/teacher.html

---

## Features

- **10 Wrong-Guess Tiles:** Tracks incorrect guesses in a clean 10-tile row (wrapping to 2×5 on narrow mobile screens), each marked with the guessed letter and an `✗` badge.
- **CSV-Powered Word Bank:** Ships with **144 curated puzzles** across 8 categories (*Everyday Objects*, *Science & Nature*, *Movies*, *Books*, *Characters*, *Places*, *Food & Drink*, *Sports & Games*) loaded directly from [`wordlist.csv`](./wordlist.csv).
- **Multi-Word Phrases & Punctuation:** Words wrap cleanly without splitting mid-word, and spaces/punctuation (`'`, `-`, etc.) are pre-revealed.
- **No-Penalty Repeated & Full-Answer Guesses:**
  - Guessing an already-tried letter shows a friendly reminder without adding a strike.
  - Clicking **Guess the Answer** lets players type the full word or phrase (case- and punctuation-insensitive) with zero penalty for wrong attempts.
- **Desktop & Mobile Ready:** Supports both physical keyboards (automatically paused while typing in the full-answer modal) and an on-screen QWERTY keyboard, plus light/dark mode and `localStorage` stats & streak tracking.
- **Teacher Studio (`teacher.html`):**
  - Build custom word lists by typing/pasting (`Category, Word`, plain words with a default category, or Excel/Google Sheets two-column paste) or importing a `.csv` file (click or drag-and-drop).
  - One-click **CSV Template** download and live preview/validation table.
  - Generates compressed shareable **Homework Links** (`?hw=...`) and high-resolution offline **QR Codes** (downloadable as PNG or printable as a classroom handout).

---

## Project Structure

```text
GuessIt/
├── index.html      # Main game shell (student & standard play)
├── style.css       # Responsive single-screen styling & light/dark themes
├── script.js       # Game loop, CSV wordlist loader, homework mode, stats
├── wordlist.csv    # Default word bank (Category,Word) read by the game
├── data.js         # Offline fallback word bank (used if opened via file://)
├── homework.js     # Shared CSV/TSV parser and compressed ?hw= URL codec
├── teacher.html    # Teacher Studio for custom lists, links, and QR codes
├── teacher.css     # Teacher Studio layout & print handout styles
├── teacher.js      # CSV import/export, live preview, link & QR generation
├── qrcode.js       # Bundled offline QR code generator (MIT)
├── favicon.svg     # Three-tile vector favicon
├── favicon.png     # 256×256 PNG favicon / Apple touch icon
└── favicon.ico     # Multi-size ICO favicon (16/32/48)
```

---

## Editing the Default Wordlist

Edit [`wordlist.csv`](./wordlist.csv) using standard two-column CSV format:

```csv
Category,Word
Science & Nature,PHOTOSYNTHESIS
Books,"CHARLOTTE'S WEB"
Characters,SPIDER-MAN
```

The game fetches `wordlist.csv` automatically when served over HTTP/HTTPS.

---

## Running Locally

Serve the folder with any static web server so `fetch('./wordlist.csv')` works cleanly:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000` (game) or `http://localhost:8000/teacher.html` (Teacher Studio).
