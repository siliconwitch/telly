(() => {
  const root = document.createElement("div");
  root.id = "telly";

  const header = document.createElement("header");
  const main = document.createElement("main");
  const playback = tellyPlayback.create();
  const popup = tellyPopup.create();

  const searchBox = document.createElement("input");
  searchBox.placeholder = "/ Search";
  searchBox.spellcheck = false;

  const tabs = ["Videos", "Music", "History"].map((name, position) => {
    const label = document.createElement("div");
    label.className = "telly-tab";
    label.textContent = name;
    label.dataset.key = position + 1;
    return { name, label, grid: null };
  });

  header.append(...tabs.map((tab) => tab.label), searchBox);
  root.append(header, main, playback.element, popup.element);
  document.documentElement.append(root);

  let openTab = null;
  let grid = null;

  const showGrid = (newGrid) => {
    grid = newGrid;
    main.replaceChildren(grid.element);
    grid.focus(grid.focusedIndex());
  };

  const showTab = (tab) => {
    openTab?.label.classList.remove("telly-open");
    openTab = tab;
    openTab.label.classList.add("telly-open");

    searchBox.value = "";
    searchBox.blur();

    tab.grid ??= tellyGrid.create(tellyLists[tab.name.toLowerCase()]());
    showGrid(tab.grid);
  };

  const search = () => {
    const query = searchBox.value.trim();
    if (!query) return;

    const list = openTab.name === "History" ? tellyLists.searchHistory(query) : tellyLists.search(query);
    searchBox.blur();
    showGrid(tellyGrid.create(list));
  };

  const toggleAccounts = () => popup.toggle("Accounts", tellyAccounts.open());
  const togglePlayback = () => popup.toggle("Playback", playback.readSections);
  const toggleKeys = () =>
    popup.toggle("Keys", () => [
      {
        heading: "Lists",
        rows: [
          { label: "Videos, Music, History", value: "1  2  3" },
          { label: "Move", value: "← ↓ ↑ →  or  h j k l" },
          { label: "Play", value: "Enter" },
          { label: "Search", value: "/" },
          { label: "Leave search", value: "Escape" },
          { label: "Accounts", value: "Ctrl-A" },
          { label: "Keys", value: "?" },
        ],
      },
      {
        heading: "While a video plays",
        rows: [
          { label: "Settings and details", value: "?" },
          { label: "Pause", value: "Space  or  k" },
          { label: "Seek 5 seconds", value: "←  →" },
          { label: "Seek 10 seconds", value: "j  l" },
          { label: "Jump to 0–90%", value: "0–9" },
          { label: "Volume", value: "↑  ↓" },
          { label: "Mute", value: "m" },
          { label: "Subtitles", value: "c" },
          { label: "Speed", value: "<  >" },
          { label: "Back to the list", value: "Escape" },
        ],
      },
    ]);

  const directions = { h: "ArrowLeft", j: "ArrowDown", k: "ArrowUp", l: "ArrowRight" };

  const listKeys = {
    1: () => showTab(tabs[0]),
    2: () => showTab(tabs[1]),
    3: () => showTab(tabs[2]),
    "/": () => searchBox.select(),
    "?": toggleKeys,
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

  const playbackKeys = {
    "?": togglePlayback,
    Escape: () => grid.focus(playback.leave()),
  };

  const popupKeys = {
    "?": popup.close,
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

    const typing = event.target === searchBox;
    const watching = playback.isOpen() && !popup.isOpen();
    const keys = popup.isOpen() ? popupKeys : watching ? playbackKeys : typing ? searchKeys : listKeys;
    const action = keys[event.key] ?? (typing ? undefined : keys[directions[event.key]]);

    // YouTube's page stays loaded behind telly and has shortcuts of its own.
    if (action || !watching) event.stopImmediatePropagation();
    if (!action) return;

    event.preventDefault();
    action();
  };

  window.addEventListener("keydown", handleKey, true);

  const start = ({ detail: { config, error } }) => {
    if (error) {
      const message = document.createElement("div");
      message.className = "telly-grid";
      message.textContent = error;
      main.replaceChildren(message);
      return;
    }

    const { theme } = config;

    if (theme.font) {
      // Google answers with an error for a font it doesn't have, which leaves the one on this machine.
      const fontLink = document.createElement("link");
      fontLink.rel = "stylesheet";
      fontLink.href = `https://fonts.googleapis.com/css?family=${encodeURIComponent(theme.font)}:400,500`;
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

    playback.setDefaultQuality(config.quality);
    showTab(tabs.find((tab) => tab.name === config.defaultTab));
  };

  document.addEventListener("telly-config", start, { once: true });

  tellyYouTube.isSignedIn().then((signedIn) => {
    if (!signedIn) toggleAccounts();
  });
})();
