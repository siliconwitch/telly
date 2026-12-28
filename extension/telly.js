(() => {
  const root = document.createElement("div");
  root.id = "telly";

  const header = document.createElement("header");
  const main = document.createElement("main");
  const playback = tellyPlayback.create();
  const popup = tellyPopup.create();

  const searchBox = document.createElement("input");
  searchBox.placeholder = " "; // lets the styles tell whether the box is empty
  searchBox.spellcheck = false;

  const searchLabel = document.createElement("div");
  searchLabel.textContent = "Search";
  searchLabel.dataset.key = "/";

  const searchField = document.createElement("div");
  searchField.className = "telly-search";
  searchField.append(searchLabel, searchBox);

  const apiKeyBox = document.createElement("input");
  apiKeyBox.spellcheck = false;

  const keybindsLabel = document.createElement("div");
  keybindsLabel.className = "telly-tab";
  keybindsLabel.textContent = "Keybinds";
  keybindsLabel.dataset.key = "?";

  const errorLabel = document.createElement("div");
  errorLabel.className = "telly-tab telly-error";
  errorLabel.textContent = "Error log";
  errorLabel.dataset.key = "e";
  errorLabel.hidden = true;

  tellyErrors.onChange(() => {
    errorLabel.hidden = !tellyErrors.read().length;
  });

  const tabs = ["Videos", "Music", "History"].map((name, position) => {
    const label = document.createElement("div");
    label.className = "telly-tab";
    label.textContent = name;
    return { name, key: position + 1, label, grid: null };
  });

  header.append(...tabs.map((tab) => tab.label), keybindsLabel, errorLabel, searchField);
  root.append(header, main, playback.element, popup.element);
  document.documentElement.append(root);

  let openTab = null;
  let grid = null;

  const showGrid = (newGrid) => {
    grid = newGrid;
    main.replaceChildren(grid.element);
    grid.focus(grid.focusedIndex());
    grid.fill();
  };

  const isSearching = () => openTab && grid !== openTab.grid;

  const showTab = (tab) => {
    openTab?.label.classList.remove("telly-open");
    openTab = tab;
    openTab.label.classList.add("telly-open");
    for (const { key, label } of tabs) label.dataset.key = key;

    searchBox.value = "";
    searchBox.blur();

    tab.grid ??= tellyGrid.create(tellyLists[tab.name.toLowerCase()]());
    showGrid(tab.grid);
  };

  const switchTab = (tab) => {
    if (!isSearching()) showTab(tab);
  };

  const search = () => {
    const query = searchBox.value.trim();
    if (!query) return;

    const list = openTab.name === "History" ? tellyLists.searchHistory(query) : tellyLists.search(query);
    searchBox.blur();
    for (const tab of tabs) tab.label.dataset.key = tab === openTab ? "esc" : "-";
    showGrid(tellyGrid.create(list));
  };

  const enterApiKey = () => {
    apiKeyBox.value = "";
    popup.toggle("AI API key", () => [{ rows: [{ label: "AI API key", input: apiKeyBox }] }]);
  };

  const toggleAccounts = () => popup.toggle("Accounts", tellyAccounts.open(enterApiKey));
  const toggleSettings = () => popup.toggle("Settings", playback.readSettings);
  const toggleStats = () => popup.toggle("Stats", playback.readStats);

  const readErrorSections = () => {
    const errors = tellyErrors.read();
    if (!errors.length) return [{ heading: "No errors", rows: [] }];

    const rows = errors.map(({ source, message, time }) => {
      const copy = () => navigator.clipboard.writeText(message);
      const clear = () => {
        tellyErrors.clear(source);
        if (errorLabel.hidden) popup.close();
      };
      const actions = [
        { key: "y", name: "Copy", run: copy },
        { key: "c", name: "Clear", run: clear },
      ];

      // Sweden writes dates as 2026-01-31 18:05.
      const localTime = time.toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" });

      return { label: message, time: localTime, wrap: true, actions };
    });

    return [{ rows }];
  };

  const toggleErrorLog = () => {
    if (!errorLabel.hidden) popup.toggle("Error log", readErrorSections);
  };

  const toggleKeybinds = () => {
    const rows = playback.isOpen()
      ? [
          { key: "Space  k", label: "Pause" },
          { key: "←  →", label: "Seek 5 seconds" },
          { key: "j  l", label: "Seek 10 seconds" },
          { key: "0-9", label: "Jump to 0–90%" },
          { key: "↑  ↓", label: "Volume" },
          { key: "m", label: "Mute" },
          { key: "c", label: "Subtitles" },
          { key: "<  >", label: "Speed" },
          { key: "s", label: "Settings" },
          { key: "t", label: "Stats" },
          { key: "Ctrl-A", label: "Accounts" },
          { key: "esc", label: "Back to the list" },
        ]
      : [
          ...(isSearching() ? [] : tabs.map(({ key, name }) => ({ key, label: name }))),
          { key: "←  ↓  ↑  →", label: "Move" },
          { key: "h  j  k  l", label: "Move" },
          { key: "Enter", label: "Play" },
          { key: "/", label: "Search" },
          ...(isSearching() ? [{ key: "esc", label: "Leave search" }] : []),
          ...(errorLabel.hidden ? [] : [{ key: "e", label: "Error log" }]),
          { key: "Ctrl-A", label: "Accounts" },
        ];

    popup.toggle("Keybinds", () => [{ rows }]);
  };

  const directions = { h: "ArrowLeft", j: "ArrowDown", k: "ArrowUp", l: "ArrowRight" };

  const listKeys = {
    1: () => switchTab(tabs[0]),
    2: () => switchTab(tabs[1]),
    3: () => switchTab(tabs[2]),
    "/": () => searchBox.select(),
    "?": toggleKeybinds,
    e: toggleErrorLog,
    ArrowLeft: () => grid.move(-1, 0),
    ArrowRight: () => grid.move(1, 0),
    ArrowUp: () => grid.move(0, -1),
    ArrowDown: () => grid.move(0, 1),
    Enter: () => {
      if (grid.list.videos.length) playback.play(grid.list, grid.focusedIndex());
    },
    Escape: () => showTab(openTab),
  };

  const searchKeys = {
    Enter: search,
    Escape: () => showTab(openTab),
  };

  const apiKeyKeys = {
    Enter: () => {
      const apiKey = apiKeyBox.value.trim();
      if (!apiKey) return;

      tellyAccounts.saveApiKey(apiKey);
      toggleAccounts();
    },
    Escape: popup.close,
  };

  const playbackKeys = {
    "?": toggleKeybinds,
    s: toggleSettings,
    t: toggleStats,
    Escape: () => grid.focus(playback.leave()),
  };

  const popupKeys = {
    "?": toggleKeybinds,
    e: () => {
      if (!playback.isOpen()) toggleErrorLog();
    },
    s: () => {
      if (playback.isOpen()) toggleSettings();
    },
    t: () => {
      if (playback.isOpen()) toggleStats();
    },
    ArrowLeft: () => popup.change(-1),
    ArrowRight: () => popup.change(1),
    ArrowUp: () => popup.move(-1),
    ArrowDown: () => popup.move(1),
    Enter: popup.choose,
    Escape: popup.close,
  };

  const handleKey = (event) => {
    if (event.metaKey || event.altKey) return;

    if (event.ctrlKey) {
      if (event.key !== "a") return;

      event.stopImmediatePropagation();
      event.preventDefault();
      searchBox.blur();
      toggleAccounts();
      return;
    }

    const typing = [searchBox, apiKeyBox].includes(event.target);
    const listOrSearchKeys = typing ? searchKeys : listKeys;
    const pageKeys = playback.isOpen() ? playbackKeys : listOrSearchKeys;
    const viewKeys = popup.isOpen() ? { ...popupKeys, ...popup.readActionKeys() } : pageKeys;
    const keys = event.target === apiKeyBox ? apiKeyKeys : viewKeys;
    const action = keys[event.key] ?? (typing ? undefined : keys[directions[event.key]]);

    // YouTube's page stays loaded behind telly and has shortcuts of its own.
    if (action || typing || !playback.isOpen()) event.stopImmediatePropagation();
    if (!action) return;

    event.preventDefault();
    action();
  };

  window.addEventListener("keydown", handleKey, true);

  const start = ({ detail: { config, error } }) => {
    if (error) {
      tellyErrors.add("Config file", error);
      return;
    }

    const { theme } = config;

    if (theme.font) {
      // Google answers with an error for a font it doesn't have, which leaves the one on this machine.
      const fontLink = document.createElement("link");
      fontLink.rel = "stylesheet";
      fontLink.href = `https://fonts.googleapis.com/css?family=${encodeURIComponent(theme.font)}:300,400,500,700`;
      root.append(fontLink);
    }

    if (theme.wallpaper) {
      // Chromium drops a CSS variable over 2 MB, so the image can't be a data URL.
      const image = new Blob([Uint8Array.fromBase64(theme.wallpaper)]);
      theme.wallpaper = `url(${URL.createObjectURL(image)})`;
    }

    for (const [name, value] of Object.entries(theme)) {
      root.style.setProperty(`--telly-${name.replaceAll("_", "-")}`, value);
    }

    root.style.setProperty("--telly-columns", config.columns);
    root.style.setProperty("--telly-rows", config.rows);
    tellyGrid.setSize(config.columns, config.rows);

    playback.setDefaultQuality(config.quality);
    showTab(tabs.find((tab) => tab.name === config.defaultTab));
  };

  document.addEventListener("telly-config", start, { once: true });

  tellyYouTube.isSignedIn().then((signedIn) => {
    if (!signedIn) toggleAccounts();
  });
})();
