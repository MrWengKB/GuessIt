(() => {
  "use strict";

  const THEME_KEY = "guessit_theme_v1";

  const titleInput = document.getElementById("homework-title-input");
  const defaultCategoryInput = document.getElementById("default-category-input");
  const wordListInput = document.getElementById("word-list-input");
  const csvFileInput = document.getElementById("csv-file-input");
  const appendCheckbox = document.getElementById("append-csv-checkbox");
  const dropZone = document.getElementById("drop-zone");

  const downloadTplBtn = document.getElementById("download-tpl-btn");
  const loadSampleBtn = document.getElementById("load-sample-btn");
  const clearListBtn = document.getElementById("clear-list-btn");
  const exportCurrentCsvBtn = document.getElementById("export-current-csv-btn");

  const validationBanner = document.getElementById("validation-banner");
  const previewSection = document.getElementById("preview-section");
  const previewHeading = document.getElementById("preview-heading");
  const previewTbody = document.getElementById("preview-tbody");

  const generateBtn = document.getElementById("generate-btn");
  const shareOutput = document.getElementById("share-output");
  const homeworkUrlOutput = document.getElementById("homework-url-output");
  const copyLinkBtn = document.getElementById("copy-link-btn");
  const previewStudentLink = document.getElementById("preview-student-link");
  const downloadQrBtn = document.getElementById("download-qr-btn");
  const printQrBtn = document.getElementById("print-qr-btn");
  const linkMeta = document.getElementById("link-meta");

  const qrCanvas = document.getElementById("qr-canvas");
  const qrCaption = document.getElementById("qr-caption");
  const qrWarning = document.getElementById("qr-warning");
  const printTitle = document.getElementById("print-title");

  const themeBtn = document.getElementById("theme-btn");
  const themeIconEl = document.getElementById("theme-icon");

  let parsedResult = null;
  let lastGeneratedUrl = "";

  // Theme
  function initTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch (_) {
      // Ignore
    }
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(saved || (prefersDark ? "dark" : "light"));
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    themeIconEl.textContent = theme === "dark" ? "☀️" : "🌙";
    themeBtn.setAttribute(
      "aria-label",
      theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
    );
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme") || "light";
    const next = current === "dark" ? "light" : "dark";
    applyTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (_) {
      // Ignore
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Parse & Preview
  function updatePreview() {
    const raw = wordListInput.value;
    if (!raw.trim()) {
      parsedResult = null;
      validationBanner.className = "validation-banner hidden";
      previewSection.classList.add("hidden");
      shareOutput.classList.add("hidden");
      return;
    }

    const res = window.GuessItHomework.parseWordListText(raw, defaultCategoryInput.value);
    parsedResult = res;

    const categoryCount = new Set(res.items.map((item) => item.category)).size;

    if (!res.ok) {
      validationBanner.className = "validation-banner is-error";
      const msgs = res.errors.length
        ? res.errors
        : ["No valid words found. Add at least one word containing A–Z letters."];
      validationBanner.innerHTML =
        "<strong>Please fix before generating a link:</strong><ul>" +
        msgs.map((m) => `<li>${escapeHtml(m)}</li>`).join("") +
        "</ul>";
    } else if (res.warnings.length > 0) {
      validationBanner.className = "validation-banner is-warn";
      validationBanner.innerHTML =
        `<strong>Ready (${res.items.length} ${res.items.length === 1 ? "word" : "words"} across ${categoryCount} ${categoryCount === 1 ? "category" : "categories"}) — notes:</strong><ul>` +
        res.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join("") +
        "</ul>";
    } else {
      validationBanner.className = "validation-banner is-ok";
      validationBanner.textContent = `✅ Ready! ${res.items.length} ${res.items.length === 1 ? "word" : "words"} across ${categoryCount} ${categoryCount === 1 ? "category" : "categories"}.`;
    }

    if (res.items.length > 0) {
      previewSection.classList.remove("hidden");
      previewHeading.textContent = `Preview (${res.items.length} ${res.items.length === 1 ? "word" : "words"})`;
      previewTbody.innerHTML = res.items
        .map(
          (item, i) => `
          <tr>
            <td class="col-num">${i + 1}</td>
            <td>${escapeHtml(item.category)}</td>
            <td><strong>${escapeHtml(item.answer)}</strong></td>
            <td class="col-del">
              <button class="row-del-btn" type="button" data-remove-index="${i}" aria-label="Remove ${escapeHtml(item.answer)}" title="Remove">✕</button>
            </td>
          </tr>`
        )
        .join("");
    } else {
      previewSection.classList.add("hidden");
    }
  }

  function removeItemAt(index) {
    if (!parsedResult || !parsedResult.items[index]) return;
    const remaining = parsedResult.items.filter((_, i) => i !== index);
    wordListInput.value =
      remaining.length > 0 ? window.GuessItHomework.serializeItemsToCsv(remaining) : "";
    updatePreview();
  }

  // CSV Import
  function handleCsvFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || "").trim();
      if (!content) return;

      if (appendCheckbox.checked && wordListInput.value.trim()) {
        // Strip header from appended CSV if present
        const lines = content.replace(/\r\n/g, "\n").split("\n");
        const firstParsed = window.GuessItHomework.parseWordListText(lines[0], defaultCategoryInput.value);
        const toAppend =
          firstParsed.items.length === 0 && lines.length > 1 ? lines.slice(1).join("\n") : content;
        wordListInput.value = wordListInput.value.trimEnd() + "\n" + toAppend;
      } else {
        wordListInput.value = content;
        if (!titleInput.value.trim()) {
          titleInput.value = file.name.replace(/\.(csv|txt)$/i, "");
        }
      }
      updatePreview();
    };
    reader.readAsText(file, "UTF-8");
  }

  // Build Student URL
  function buildStudentBaseUrl() {
    const url = new URL("./index.html", window.location.href);
    // Clean up index.html to root path on http/https for shorter QR codes
    if (url.protocol === "http:" || url.protocol === "https:") {
      url.pathname = url.pathname.replace(/\/index\.html$/, "/");
    }
    url.search = "";
    url.hash = "";
    return url.toString();
  }

  // QR Code Rendering on Canvas (high-DPI crisp output)
  function renderQrToCanvas(text) {
    qrWarning.classList.add("hidden");
    qrWarning.textContent = "";

    const ctx = qrCanvas.getContext("2d");
    const size = 480;
    qrCanvas.width = size;
    qrCanvas.height = size;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);

    if (typeof window.qrcode !== "function") {
      qrWarning.textContent = "QR generator failed to load. You can still copy and share the link.";
      qrWarning.classList.remove("hidden");
      return false;
    }

    try {
      // Auto-select version (0) with Medium ECC first, fallback to Low ECC for very large lists
      let qr = null;
      try {
        qr = window.qrcode(0, "M");
        qr.addData(text);
        qr.make();
      } catch (_) {
        qr = window.qrcode(0, "L");
        qr.addData(text);
        qr.make();
      }

      const count = qr.getModuleCount();
      const quietModules = 4;
      const totalModules = count + quietModules * 2;
      const cellSize = Math.floor(size / totalModules);
      const actualSize = cellSize * totalModules;
      const offset = Math.floor((size - actualSize) / 2);

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, size, size);

      ctx.fillStyle = "#0f172a";
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect(
              offset + (c + quietModules) * cellSize,
              offset + (r + quietModules) * cellSize,
              cellSize,
              cellSize
            );
          }
        }
      }
      return true;
    } catch (_) {
      qrWarning.textContent =
        "This word list is too large for a single QR code. Share the homework link directly, or split into smaller lists.";
      qrWarning.classList.remove("hidden");
      return false;
    }
  }

  function downloadQrPng() {
    if (!lastGeneratedUrl) return;
    const title = titleInput.value.trim() || "Guess It! Homework";

    const exportCanvas = document.createElement("canvas");
    const width = 560;
    const height = 650;
    exportCanvas.width = width;
    exportCanvas.height = height;
    const ctx = exportCanvas.getContext("2d");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 28px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(title.slice(0, 34), width / 2, 54);

    ctx.drawImage(qrCanvas, 40, 78, 480, 480);

    ctx.fillStyle = "#475569";
    ctx.font = "600 20px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText("Scan to play Guess It!", width / 2, 602);

    const safeSlug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "homework";

    const link = document.createElement("a");
    link.download = `guessit-${safeSlug}-qr.png`;
    link.href = exportCanvas.toDataURL("image/png");
    link.click();
  }

  async function generateShareLink() {
    updatePreview();
    if (!parsedResult || !parsedResult.ok) {
      wordListInput.focus();
      return;
    }

    const title = titleInput.value.trim();
    const encoded = await window.GuessItHomework.encodeHomeworkPayload(title, parsedResult.items);
    const fullUrl = `${buildStudentBaseUrl()}?hw=${encoded}`;
    lastGeneratedUrl = fullUrl;

    homeworkUrlOutput.value = fullUrl;
    previewStudentLink.href = fullUrl;
    shareOutput.classList.remove("hidden");

    const catCount = new Set(parsedResult.items.map((item) => item.category)).size;
    const qrQuality =
      fullUrl.length <= 600
        ? "Great length for fast QR scanning."
        : fullUrl.length <= 1500
          ? "Medium density QR — still scannable on phones/tablets."
          : "Long URL — test scanning or share the link directly.";

    linkMeta.textContent = `${parsedResult.items.length} words · ${catCount} ${catCount === 1 ? "category" : "categories"} · ${fullUrl.length} chars — ${qrQuality}`;

    printTitle.textContent = title ? `Guess It! — ${title}` : "Guess It! Homework";
    qrCaption.textContent = title ? `Scan to play: ${title}` : "Scan to play Guess It!";

    renderQrToCanvas(fullUrl);
    shareOutput.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // Event Bindings
  function bindEvents() {
    themeBtn.addEventListener("click", toggleTheme);

    wordListInput.addEventListener("input", updatePreview);
    defaultCategoryInput.addEventListener("input", updatePreview);

    previewTbody.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-remove-index]");
      if (!btn) return;
      const idx = Number(btn.getAttribute("data-remove-index"));
      if (!Number.isNaN(idx)) removeItemAt(idx);
    });

    downloadTplBtn.addEventListener("click", () => {
      const csv = window.GuessItHomework.generateTemplateCsv();
      downloadFile("guessit-template.csv", csv, "text/csv;charset=utf-8");
    });

    exportCurrentCsvBtn.addEventListener("click", () => {
      if (!parsedResult || parsedResult.items.length === 0) return;
      const csv = window.GuessItHomework.serializeItemsToCsv(parsedResult.items) + "\n";
      const slug = (titleInput.value.trim() || "wordlist")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      downloadFile(`guessit-${slug || "wordlist"}.csv`, csv, "text/csv;charset=utf-8");
    });

    loadSampleBtn.addEventListener("click", () => {
      if (!titleInput.value.trim()) {
        titleInput.value = "Sample Review List";
      }
      wordListInput.value = window.GuessItHomework.generateTemplateCsv().trim();
      updatePreview();
    });

    clearListBtn.addEventListener("click", () => {
      wordListInput.value = "";
      titleInput.value = "";
      updatePreview();
    });

    csvFileInput.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      handleCsvFile(file);
      csvFileInput.value = "";
    });

    // Drag & Drop CSV
    ["dragenter", "dragover"].forEach((evt) => {
      dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropZone.classList.add("drag-over");
      });
    });

    ["dragleave", "drop"].forEach((evt) => {
      dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropZone.classList.remove("drag-over");
      });
    });

    dropZone.addEventListener("drop", (e) => {
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      handleCsvFile(file);
    });

    generateBtn.addEventListener("click", generateShareLink);

    copyLinkBtn.addEventListener("click", async () => {
      if (!homeworkUrlOutput.value) return;
      try {
        await navigator.clipboard.writeText(homeworkUrlOutput.value);
      } catch (_) {
        homeworkUrlOutput.select();
        document.execCommand("copy");
      }
      const prev = copyLinkBtn.textContent;
      copyLinkBtn.textContent = "✅ Copied!";
      setTimeout(() => {
        copyLinkBtn.textContent = prev;
      }, 1800);
    });

    downloadQrBtn.addEventListener("click", downloadQrPng);
    printQrBtn.addEventListener("click", () => window.print());
  }

  initTheme();
  bindEvents();
})();
