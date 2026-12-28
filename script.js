(() => {
  "use strict";

  const MAX_WRONG = 10;
  const KEYBOARD_ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
  const STORAGE_KEYS = {
    stats: "guessit_stats_v1",
    used: "guessit_used_v1",
    theme: "guessit_theme_v1"
  };

  // DOM References
  const categoryFilterEl = document.getElementById("category-filter");
  const categoryNameEl = document.getElementById("category-name");
  const wrongCountLabelEl = document.getElementById("wrong-count-label");
  const remainingLabelEl = document.getElementById("remaining-label");
  const wrongTilesEl = document.getElementById("wrong-tiles");
  const wordBoardEl = document.getElementById("word-board");
  const feedbackBarEl = document.getElementById("feedback-bar");
  const keyboardEl = document.getElementById("keyboard");

  const openGuessBtn = document.getElementById("open-guess-btn");
  const openGuessLabelEl = document.getElementById("open-guess-label");
  const newGameBtn = document.getElementById("new-game-btn");
  const statsBtn = document.getElementById("stats-btn");
  const teacherLinkEl = document.getElementById("teacher-link");
  const themeBtn = document.getElementById("theme-btn");
  const themeIconEl = document.getElementById("theme-icon");

  const homeworkBannerEl = document.getElementById("homework-banner");
  const homeworkTitleEl = document.getElementById("homework-title");
  const homeworkProgressEl = document.getElementById("homework-progress");
  const exitHomeworkBtn = document.getElementById("exit-homework-btn");

  const guessModalEl = document.getElementById("guess-modal");
  const fullGuessFormEl = document.getElementById("full-guess-form");
  const fullGuessInputEl = document.getElementById("full-guess-input");
  const guessModalErrorEl = document.getElementById("guess-modal-error");

  const resultModalEl = document.getElementById("result-modal");
  const resultBadgeEl = document.getElementById("result-badge");
  const resultTitleEl = document.getElementById("result-title");
  const resultSubtitleEl = document.getElementById("result-subtitle");
  const resultCategoryEl = document.getElementById("result-category");
  const resultAnswerEl = document.getElementById("result-answer");
  const resultWrongCountEl = document.getElementById("result-wrong-count");
  const resultStreakEl = document.getElementById("result-streak");
  const playAgainBtn = document.getElementById("play-again-btn");

  const statsModalEl = document.getElementById("stats-modal");
  const statPlayedEl = document.getElementById("stat-played");
  const statWinPctEl = document.getElementById("stat-win-pct");
  const statCurrentStreakEl = document.getElementById("stat-current-streak");
  const statMaxStreakEl = document.getElementById("stat-max-streak");
  const resetStatsBtn = document.getElementById("reset-stats-btn");

  // Game State
  let activeBank = typeof PUZZLE_BANK !== "undefined" ? PUZZLE_BANK : [];
  let homeworkMode = null; // { title, total, solvedSet: Set }
  let currentPuzzle = null;
  let selectedCategory = "ALL";
  let guessedLetters = new Set();
  let wrongLetters = [];
  let gameStatus = "playing"; // "playing" | "won" | "lost"
  let feedbackTimeout = null;
  let stats = loadStats();
  let usedAnswers = loadUsedAnswers();

  // Utilities
  function isAlpha(ch) {
    return /^[A-Z]$/.test(ch);
  }

  function normalizeAnswer(str) {
    return String(str || "")
      .trim()
      .toUpperCase()
      .replace(/['’\-:.,!?&]/g, "")
      .replace(/\s+/g, " ");
  }

  function loadStats() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.stats);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          played: Number(parsed.played) || 0,
          won: Number(parsed.won) || 0,
          currentStreak: Number(parsed.currentStreak) || 0,
          maxStreak: Number(parsed.maxStreak) || 0
        };
      }
    } catch (_) {
      // Ignore storage errors
    }
    return { played: 0, won: 0, currentStreak: 0, maxStreak: 0 };
  }

  function saveStats() {
    try {
      localStorage.setItem(STORAGE_KEYS.stats, JSON.stringify(stats));
    } catch (_) {
      // Ignore storage errors
    }
  }

  function loadUsedAnswers() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.used);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return new Set(parsed);
      }
    } catch (_) {
      // Ignore storage errors
    }
    return new Set();
  }

  function saveUsedAnswers() {
    try {
      localStorage.setItem(STORAGE_KEYS.used, JSON.stringify([...usedAnswers]));
    } catch (_) {
      // Ignore storage errors
    }
  }

  // Theme Handling
  function initTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(STORAGE_KEYS.theme);
    } catch (_) {
      // Ignore
    }
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = saved || (prefersDark ? "dark" : "light");
    applyTheme(theme);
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
      localStorage.setItem(STORAGE_KEYS.theme, next);
    } catch (_) {
      // Ignore
    }
  }

  // Category Dropdown
  function populateCategories() {
    categoryFilterEl.innerHTML = '<option value="ALL">All Categories</option>';
    const categories = [...new Set(activeBank.map((p) => p.category))];
    categories.forEach((cat) => {
      const option = document.createElement("option");
      option.value = cat;
      option.textContent = cat;
      categoryFilterEl.appendChild(option);
    });
    selectedCategory = "ALL";
    categoryFilterEl.value = "ALL";
    categoryFilterEl.classList.toggle("hidden", categories.length <= 1);
  }

  function updateHomeworkBanner() {
    if (!homeworkMode) {
      homeworkBannerEl.classList.add("hidden");
      if (teacherLinkEl) teacherLinkEl.classList.remove("hidden");
      return;
    }
    homeworkBannerEl.classList.remove("hidden");
    if (teacherLinkEl) teacherLinkEl.classList.add("hidden");
    homeworkTitleEl.textContent = homeworkMode.title || "Custom Word List";
    homeworkProgressEl.textContent = `${homeworkMode.solvedSet.size} / ${homeworkMode.total} solved`;
  }

  // Puzzle Selection (avoids repeating until pool is exhausted)
  function pickNextPuzzle() {
    const pool =
      selectedCategory === "ALL"
        ? activeBank
        : activeBank.filter((p) => p.category === selectedCategory);

    if (pool.length === 0) return null;

    let candidates = pool.filter((p) => !usedAnswers.has(p.answer));

    if (candidates.length === 0) {
      // Reset only the answers belonging to the current pool
      pool.forEach((p) => usedAnswers.delete(p.answer));
      candidates = pool.filter((p) => !currentPuzzle || p.answer !== currentPuzzle.answer);
      if (candidates.length === 0) {
        candidates = pool;
      }
    }

    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    usedAnswers.add(chosen.answer);
    if (!homeworkMode) {
      saveUsedAnswers();
    }
    return chosen;
  }

  // Feedback Bar
  function showFeedback(message, type = "info", duration = 2200) {
    if (feedbackTimeout) {
      clearTimeout(feedbackTimeout);
      feedbackTimeout = null;
    }
    feedbackBarEl.textContent = message;
    feedbackBarEl.className = `feedback-bar visible ${type}`;

    if (duration > 0) {
      feedbackTimeout = setTimeout(() => {
        feedbackBarEl.classList.remove("visible");
      }, duration);
    }
  }

  function clearFeedback() {
    if (feedbackTimeout) {
      clearTimeout(feedbackTimeout);
      feedbackTimeout = null;
    }
    feedbackBarEl.textContent = "";
    feedbackBarEl.className = "feedback-bar";
  }

  function triggerShake(el) {
    if (!el) return;
    el.classList.remove("shake");
    // Force reflow to restart animation
    void el.offsetWidth;
    el.classList.add("shake");
  }

  // Rendering
  function renderWrongTiles() {
    wrongTilesEl.innerHTML = "";
    for (let i = 0; i < MAX_WRONG; i++) {
      const letter = wrongLetters[i] || "";
      const tile = document.createElement("div");
      tile.className = letter ? "wrong-tile filled" : "wrong-tile";
      tile.setAttribute("role", "listitem");
      tile.setAttribute(
        "aria-label",
        letter ? `Wrong guess ${i + 1}: ${letter}` : `Empty wrong guess slot ${i + 1}`
      );
      if (letter) {
        tile.dataset.letter = letter;
        tile.innerHTML = `<span>${letter}</span><span class="tile-cross" aria-hidden="true">✗</span>`;
      }
      wrongTilesEl.appendChild(tile);
    }

    const wrongCount = wrongLetters.length;
    const remaining = MAX_WRONG - wrongCount;
    wrongCountLabelEl.textContent = `Wrong Guesses: ${wrongCount} / ${MAX_WRONG}`;
    remainingLabelEl.textContent =
      remaining === 1 ? "1 chance left" : `${remaining} chances left`;
    remainingLabelEl.classList.toggle("low", remaining <= 3);
  }

  function renderBoard(newlyRevealedLetter = null) {
    wordBoardEl.innerHTML = "";
    const words = currentPuzzle.answer.split(" ");

    words.forEach((word) => {
      const wordGroup = document.createElement("div");
      wordGroup.className = "word-group";

      for (const ch of word) {
        const slot = document.createElement("span");
        if (!isAlpha(ch)) {
          slot.className = "letter-slot punctuation";
          slot.textContent = ch;
          slot.setAttribute("aria-label", ch);
        } else if (guessedLetters.has(ch) || gameStatus === "won") {
          slot.className = "letter-slot revealed";
          slot.textContent = ch;
          slot.setAttribute("aria-label", ch);
          if (newlyRevealedLetter && ch !== newlyRevealedLetter) {
            slot.style.animation = "none";
          }
        } else if (gameStatus === "lost") {
          slot.className = "letter-slot missed";
          slot.textContent = ch;
          slot.setAttribute("aria-label", `Missed letter ${ch}`);
        } else {
          slot.className = "letter-slot";
          slot.textContent = "";
          slot.setAttribute("aria-label", "Blank letter");
        }
        wordGroup.appendChild(slot);
      }

      wordBoardEl.appendChild(wordGroup);
    });
  }

  function renderKeyboard() {
    keyboardEl.innerHTML = "";
    KEYBOARD_ROWS.forEach((rowLetters) => {
      const rowEl = document.createElement("div");
      rowEl.className = "keyboard-row";

      for (const letter of rowLetters) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "key-btn";
        btn.dataset.letter = letter;
        btn.textContent = letter;
        btn.setAttribute("aria-label", `Guess letter ${letter}`);

        btn.addEventListener("click", () => handleLetterGuess(letter));
        rowEl.appendChild(btn);
      }
      keyboardEl.appendChild(rowEl);
    });
    updateKeyboardStates();
  }

  function updateKeyboardStates() {
    const buttons = keyboardEl.querySelectorAll(".key-btn");
    buttons.forEach((btn) => {
      const letter = btn.dataset.letter;
      btn.classList.remove("used", "correct", "wrong");
      btn.innerHTML = letter;

      if (guessedLetters.has(letter)) {
        btn.classList.add("used");
        if (currentPuzzle.answer.includes(letter)) {
          btn.classList.add("correct");
          btn.setAttribute("aria-label", `${letter}, already guessed, correct`);
        } else {
          btn.classList.add("wrong");
          btn.innerHTML = `${letter}<span class="key-cross" aria-hidden="true">✗</span>`;
          btn.setAttribute("aria-label", `${letter}, already guessed, wrong`);
        }
      } else {
        btn.setAttribute("aria-label", `Guess letter ${letter}`);
      }
    });
  }

  function updateActionButton() {
    if (gameStatus === "playing") {
      openGuessBtn.classList.remove("play-again-mode");
      openGuessLabelEl.textContent = "Guess the Answer";
    } else {
      openGuessBtn.classList.add("play-again-mode");
      openGuessLabelEl.textContent = "Play Again";
    }
  }

  // Core Gameplay Logic
  function isPuzzleSolved() {
    for (const ch of currentPuzzle.answer) {
      if (isAlpha(ch) && !guessedLetters.has(ch)) {
        return false;
      }
    }
    return true;
  }

  function handleLetterGuess(rawLetter) {
    if (gameStatus !== "playing") return;

    const letter = rawLetter.toUpperCase();
    if (!isAlpha(letter)) return;

    // Repeated guess: no penalty, friendly reminder + subtle shake
    if (guessedLetters.has(letter)) {
      showFeedback(`You already tried '${letter}'! No penalty.`, "warning");
      const keyBtn = keyboardEl.querySelector(`.key-btn[data-letter="${letter}"]`);
      triggerShake(keyBtn);
      const wrongTile = wrongTilesEl.querySelector(`.wrong-tile[data-letter="${letter}"]`);
      triggerShake(wrongTile);
      return;
    }

    guessedLetters.add(letter);

    if (currentPuzzle.answer.includes(letter)) {
      renderBoard(letter);
      updateKeyboardStates();

      if (isPuzzleSolved()) {
        endRound("won", "You solved the puzzle!");
      } else {
        showFeedback(`Nice! '${letter}' is in the answer.`, "success", 1500);
      }
    } else {
      wrongLetters.push(letter);
      renderWrongTiles();
      updateKeyboardStates();

      if (wrongLetters.length >= MAX_WRONG) {
        endRound("lost", "All 10 wrong-guess tiles are filled.");
      } else {
        const left = MAX_WRONG - wrongLetters.length;
        showFeedback(
          `No '${letter}'. ${left} ${left === 1 ? "chance" : "chances"} left.`,
          "error",
          1700
        );
      }
    }
  }

  function handleFullGuessSubmit(event) {
    event.preventDefault();
    if (gameStatus !== "playing") return;

    const rawInput = fullGuessInputEl.value;
    if (!rawInput.trim()) {
      guessModalErrorEl.textContent = "Please enter a guess first.";
      fullGuessInputEl.focus();
      return;
    }

    const normalizedGuess = normalizeAnswer(rawInput);
    const normalizedTarget = normalizeAnswer(currentPuzzle.answer);

    if (normalizedGuess === normalizedTarget) {
      // Reveal every letter and win immediately
      for (const ch of currentPuzzle.answer) {
        if (isAlpha(ch)) guessedLetters.add(ch);
      }
      closeModal(guessModalEl);
      endRound("won", "Spot on! You guessed the full answer!");
    } else {
      // Zero penalty! Clear input, close modal, and reassure player
      fullGuessInputEl.value = "";
      guessModalErrorEl.textContent = "";
      closeModal(guessModalEl);
      showFeedback("Not quite! No penalty — keep guessing.", "warning", 2600);
    }
  }

  function endRound(outcome, subtitle) {
    gameStatus = outcome;
    stats.played += 1;
    if (outcome === "won") {
      stats.won += 1;
      stats.currentStreak += 1;
      if (stats.currentStreak > stats.maxStreak) {
        stats.maxStreak = stats.currentStreak;
      }
      if (homeworkMode && currentPuzzle) {
        homeworkMode.solvedSet.add(currentPuzzle.answer);
        updateHomeworkBanner();
      }
    } else {
      stats.currentStreak = 0;
    }
    saveStats();

    renderBoard();
    updateKeyboardStates();
    updateActionButton();

    const finishedHomework =
      homeworkMode && outcome === "won" && homeworkMode.solvedSet.size >= homeworkMode.total;

    resultBadgeEl.textContent = finishedHomework ? "🎓" : outcome === "won" ? "🎉" : "💡";
    resultTitleEl.textContent = finishedHomework
      ? "Homework Complete!"
      : outcome === "won"
        ? "You Won!"
        : "Out of Guesses!";
    resultSubtitleEl.textContent = finishedHomework
      ? `You solved all ${homeworkMode.total} puzzles in this list!`
      : subtitle;
    resultCategoryEl.textContent = currentPuzzle.category;
    resultAnswerEl.textContent = currentPuzzle.answer;
    resultWrongCountEl.textContent = `${wrongLetters.length} / ${MAX_WRONG}`;
    resultStreakEl.textContent = String(stats.currentStreak);
    playAgainBtn.textContent = finishedHomework ? "Replay Homework" : "Play Again";

    if (finishedHomework) {
      homeworkMode.solvedSet.clear();
      usedAnswers = new Set();
    }

    showFeedback(
      outcome === "won" ? "You won the round!" : `Answer: ${currentPuzzle.answer}`,
      outcome === "won" ? "success" : "info",
      0
    );

    setTimeout(() => {
      openModal(resultModalEl);
      playAgainBtn.focus();
    }, 260);
  }

  function startNewGame() {
    closeAllModals();
    currentPuzzle = pickNextPuzzle();
    guessedLetters = new Set();
    wrongLetters = [];
    gameStatus = "playing";

    categoryNameEl.textContent = currentPuzzle.category;
    clearFeedback();
    renderWrongTiles();
    renderBoard();
    updateKeyboardStates();
    updateActionButton();
  }

  // Modals
  function isAnyModalOpen() {
    return (
      !guessModalEl.classList.contains("hidden") ||
      !resultModalEl.classList.contains("hidden") ||
      !statsModalEl.classList.contains("hidden")
    );
  }

  function openModal(modalEl) {
    modalEl.classList.remove("hidden");
  }

  function closeModal(modalEl) {
    modalEl.classList.add("hidden");
  }

  function closeAllModals() {
    closeModal(guessModalEl);
    closeModal(resultModalEl);
    closeModal(statsModalEl);
  }

  function openGuessModal() {
    if (gameStatus !== "playing") {
      startNewGame();
      return;
    }
    fullGuessInputEl.value = "";
    guessModalErrorEl.textContent = "";
    openModal(guessModalEl);
    setTimeout(() => fullGuessInputEl.focus(), 30);
  }

  function openStatsModal() {
    const winPct = stats.played > 0 ? Math.round((stats.won / stats.played) * 100) : 0;
    statPlayedEl.textContent = String(stats.played);
    statWinPctEl.textContent = `${winPct}%`;
    statCurrentStreakEl.textContent = String(stats.currentStreak);
    statMaxStreakEl.textContent = String(stats.maxStreak);
    openModal(statsModalEl);
  }

  // Event Listeners
  function bindEvents() {
    categoryFilterEl.addEventListener("change", (e) => {
      selectedCategory = e.target.value;
      startNewGame();
    });

    newGameBtn.addEventListener("click", startNewGame);
    openGuessBtn.addEventListener("click", openGuessModal);
    playAgainBtn.addEventListener("click", startNewGame);
    statsBtn.addEventListener("click", openStatsModal);
    themeBtn.addEventListener("click", toggleTheme);

    if (exitHomeworkBtn) {
      exitHomeworkBtn.addEventListener("click", async () => {
        homeworkMode = null;
        usedAnswers = loadUsedAnswers();
        if (window.history && window.history.replaceState) {
          const cleanUrl = window.location.pathname;
          window.history.replaceState({}, "", cleanUrl);
        }
        await loadDefaultWordlist();
        populateCategories();
        updateHomeworkBanner();
        startNewGame();
      });
    }

    fullGuessFormEl.addEventListener("submit", handleFullGuessSubmit);
    fullGuessInputEl.addEventListener("input", () => {
      if (guessModalErrorEl.textContent) {
        guessModalErrorEl.textContent = "";
      }
    });

    resetStatsBtn.addEventListener("click", () => {
      stats = { played: 0, won: 0, currentStreak: 0, maxStreak: 0 };
      saveStats();
      openStatsModal();
    });

    // Close modal buttons & backdrop clicks
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-close-modal");
        const modal = document.getElementById(id);
        if (modal) closeModal(modal);
      });
    });

    [guessModalEl, resultModalEl, statsModalEl].forEach((modal) => {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeModal(modal);
      });
    });

    // Physical keyboard handling
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === "Escape" && isAnyModalOpen()) {
        closeAllModals();
        return;
      }

      // If result modal is open, Enter starts a new game
      if (!resultModalEl.classList.contains("hidden") && e.key === "Enter") {
        e.preventDefault();
        startNewGame();
        return;
      }

      // Pause single-letter handling when a modal or text input/select is focused
      const activeTag = document.activeElement ? document.activeElement.tagName : "";
      if (isAnyModalOpen() || activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT") {
        return;
      }

      if (e.key.length === 1 && /^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        handleLetterGuess(e.key.toUpperCase());
      }
    });
  }

  async function loadDefaultWordlist() {
    if (window.GuessItHomework) {
      try {
        const res = await fetch("./wordlist.csv", { cache: "no-cache" });
        if (res.ok) {
          const csvText = await res.text();
          const parsed = window.GuessItHomework.parseWordListText(csvText, "General");
          if (parsed.items && parsed.items.length > 0) {
            activeBank = parsed.items;
            return;
          }
        }
      } catch (_) {
        // Fallback to PUZZLE_BANK (e.g., when opened via file://)
      }
    }
    activeBank = typeof PUZZLE_BANK !== "undefined" ? PUZZLE_BANK : [];
  }

  // Init
  async function init() {
    initTheme();
    renderKeyboard();
    bindEvents();

    const hwParam = window.GuessItHomework ? window.GuessItHomework.getHomeworkParamFromUrl() : null;
    if (hwParam) {
      const hw = await window.GuessItHomework.decodeHomeworkPayload(hwParam);
      if (hw && hw.items.length > 0) {
        activeBank = hw.items;
        homeworkMode = {
          title: hw.title,
          total: hw.items.length,
          solvedSet: new Set()
        };
        usedAnswers = new Set();
      } else {
        await loadDefaultWordlist();
        showFeedback("Could not read homework link — loaded default puzzles instead.", "warning", 3500);
      }
    } else {
      await loadDefaultWordlist();
    }

    populateCategories();
    updateHomeworkBanner();
    startNewGame();
  }

  init();
})();
