(function (global) {
  "use strict";

  const HAS_ALPHA = /[A-Z]/;

  function bytesToBase64Url(bytes) {
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function base64UrlToBytes(str) {
    let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
    while (base64.length % 4 !== 0) {
      base64 += "=";
    }
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  async function deflateRaw(bytes) {
    const cs = new CompressionStream("deflate-raw");
    const writer = cs.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(buf);
  }

  async function inflateRaw(bytes) {
    const ds = new DecompressionStream("deflate-raw");
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(buf);
  }

  async function encodeHomeworkPayload(title, items) {
    const compact = {
      t: String(title || "").trim().slice(0, 80),
      i: items.map((item) => [item.category, item.answer])
    };
    const json = JSON.stringify(compact);
    const utf8 = new TextEncoder().encode(json);

    if (typeof CompressionStream === "function") {
      try {
        const compressed = await deflateRaw(utf8);
        if (compressed.length < utf8.length) {
          return "z." + bytesToBase64Url(compressed);
        }
      } catch (_) {
        // Fall through to plain encoding
      }
    }
    return "p." + bytesToBase64Url(utf8);
  }

  async function decodeHomeworkPayload(encoded) {
    if (!encoded || typeof encoded !== "string") return null;
    try {
      let jsonStr = "";
      if (encoded.startsWith("z.")) {
        if (typeof DecompressionStream !== "function") return null;
        const rawBytes = base64UrlToBytes(encoded.slice(2));
        const inflated = await inflateRaw(rawBytes);
        jsonStr = new TextDecoder().decode(inflated);
      } else if (encoded.startsWith("p.")) {
        const rawBytes = base64UrlToBytes(encoded.slice(2));
        jsonStr = new TextDecoder().decode(rawBytes);
      } else {
        const rawBytes = base64UrlToBytes(encoded);
        jsonStr = new TextDecoder().decode(rawBytes);
      }

      const data = JSON.parse(jsonStr);
      if (!data || !Array.isArray(data.i)) return null;

      const items = [];
      for (const pair of data.i) {
        if (!Array.isArray(pair) || pair.length < 2) continue;
        const category = String(pair[0] || "General").trim() || "General";
        const answer = String(pair[1] || "").trim().toUpperCase().replace(/\s+/g, " ");
        if (answer && HAS_ALPHA.test(answer)) {
          items.push({ category, answer });
        }
      }
      if (items.length === 0) return null;

      return {
        title: String(data.t || "").trim(),
        items
      };
    } catch (_) {
      return null;
    }
  }

  function getHomeworkParamFromUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const q = params.get("hw");
      if (q) return q.trim();
      if (window.location.hash && window.location.hash.startsWith("#hw=")) {
        return decodeURIComponent(window.location.hash.slice(4)).trim();
      }
    } catch (_) {
      // Ignore
    }
    return null;
  }

  // RFC-4180 compatible CSV/TSV parser
  function parseCsvRows(text) {
    const rows = [];
    const cleaned = String(text || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (inQuotes) {
        if (ch === '"') {
          if (cleaned[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ",") {
          row.push(field);
          field = "";
        } else if (ch === "\n") {
          row.push(field);
          rows.push(row);
          row = [];
          field = "";
        } else {
          field += ch;
        }
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }

  function isHeaderRow(col1, col2) {
    const a = String(col1 || "").trim().toLowerCase();
    const b = String(col2 || "").trim().toLowerCase();
    const catHeaders = new Set(["category", "categories", "topic", "subject", "group"]);
    const wordHeaders = new Set(["word", "words", "answer", "answers", "phrase", "phrases", "term", "terms", "word / phrase", "word/phrase"]);
    return catHeaders.has(a) && wordHeaders.has(b);
  }

  function parseWordListText(rawText, defaultCategory) {
    const fallbackCat = String(defaultCategory || "Custom").trim() || "Custom";
    const rows = parseCsvRows(rawText);

    const items = [];
    const errors = [];
    const warnings = [];
    const seen = new Set();

    rows.forEach((rawRow, idx) => {
      const lineNum = idx + 1;
      const nonEmpty = rawRow.some((cell) => String(cell || "").trim() !== "");
      if (!nonEmpty) return;

      let category = "";
      let answer = "";

      if (rawRow.length === 1) {
        const single = String(rawRow[0] || "").trim();
        // Support tab-separated paste from Excel / Google Sheets
        if (single.includes("\t")) {
          const parts = single.split("\t");
          category = String(parts[0] || "").trim() || fallbackCat;
          answer = parts.slice(1).join(" ").trim();
        } else {
          category = fallbackCat;
          answer = single;
        }
      } else {
        category = String(rawRow[0] || "").trim() || fallbackCat;
        answer = rawRow.slice(1).join(",").trim();
      }

      if (idx === 0 && isHeaderRow(category, answer)) {
        return;
      }

      answer = answer.toUpperCase().replace(/\s+/g, " ");
      if (!answer) {
        errors.push(`Line ${lineNum}: missing word or phrase.`);
        return;
      }

      if (!HAS_ALPHA.test(answer)) {
        errors.push(`Line ${lineNum}: "${answer}" must contain at least one A–Z letter.`);
        return;
      }

      if (answer.length > 48) {
        warnings.push(`Line ${lineNum}: "${answer}" is quite long (${answer.length} chars) and may wrap tightly on small screens.`);
      }

      const dedupeKey = `${category.toLowerCase()}::${answer}`;
      if (seen.has(dedupeKey)) {
        warnings.push(`Line ${lineNum}: duplicate entry "${answer}" skipped.`);
        return;
      }
      seen.add(dedupeKey);

      items.push({ category, answer });
    });

    return {
      ok: errors.length === 0 && items.length > 0,
      items,
      errors,
      warnings
    };
  }

  function generateTemplateCsv() {
    const lines = [
      "Category,Word",
      "Science,PHOTOSYNTHESIS",
      "Science,SOLAR SYSTEM",
      "Science,GRAVITY",
      "Books,\"CHARLOTTE'S WEB\"",
      "Characters,SPIDER-MAN",
      "Places,EIFFEL TOWER",
      "Everyday Objects,WASHING MACHINE",
      "Food & Drink,CHOCOLATE CAKE"
    ];
    return lines.join("\n") + "\n";
  }

  function escapeCsvField(val) {
    const str = String(val || "");
    if (/[",\n\r]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function serializeItemsToCsv(items) {
    const lines = ["Category,Word"];
    items.forEach((item) => {
      lines.push(`${escapeCsvField(item.category)},${escapeCsvField(item.answer)}`);
    });
    return lines.join("\n");
  }

  global.GuessItHomework = {
    encodeHomeworkPayload,
    decodeHomeworkPayload,
    getHomeworkParamFromUrl,
    parseWordListText,
    generateTemplateCsv,
    serializeItemsToCsv
  };
})(window);
