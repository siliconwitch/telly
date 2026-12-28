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

  const createLabel = (name, key) => {
    const label = document.createElement("div");
    label.className = "telly-tab";
    label.textContent = name;
    label.dataset.key = key;
    return label;
  };

  const createTab = (name, key, createList) => ({ name, key, label: createLabel(name, key), createList, grid: null });

  const tabs = [
    createTab("Videos", 1, tellyLists.videos),
    createTab("Music", 2, tellyLists.music),
    createTab("History", 3, tellyLists.history),
  ];

  const showHeader = (...labels) => header.replaceChildren(...labels, keybindsLabel, errorLabel, searchField);
  showHeader(...tabs.map(({ label }) => label));

  root.append(header, main, playback.element, popup.element);
  document.documentElement.append(root);

  let mainTab = null; // the one of the three tabs that the channel view goes back to
  let openTab = null;
  let channel = null;
  let grid = null;
  let analytics = null;

  const showGrid = (newGrid) => {
    grid = newGrid;
    analytics = null;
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

    tab.grid ??= tellyGrid.create(tab.createList());
    showGrid(tab.grid);
  };

  const showMainTab = (tab) => {
    mainTab = tab;
    channel = null;
    showHeader(...tabs.map(({ label }) => label));
    showTab(tab);
  };

  const switchTab = (tab) => {
    if (!isSearching()) showMainTab(tab);
  };

  const openAnalytics = () => {
    if (isSearching()) return;

    openTab?.label.classList.remove("telly-open");
    analytics = tellyAnalytics.open();
    main.replaceChildren(analytics.element);
  };

  const showSubscription = ({ isSubscribed, subscriptionLabel }) => {
    subscriptionLabel.textContent = isSubscribed ? "Unsubscribe" : "Subscribe";
    subscriptionLabel.dataset.key = isSubscribed ? "u" : "s";
  };

  const openChannel = (video) => {
    const found = tellyYouTube.findChannel(video.id);
    const opened = {
      found,
      videos: createTab("Videos", "v", () => tellyLists.uploads(found)),
      playlists: createTab("Playlists", "p", () => tellyLists.playlists(found)),
      subscriptionLabel: createLabel("Subscribe", "-"),
    };

    found.then(
      ({ id, isSubscribed }) => {
        opened.id = id;
        opened.isSubscribed = isSubscribed;
        showSubscription(opened);
      },
      () => {}, // the Videos list logs the error
    );

    channel = opened;
    showHeader(createLabel("Back", "esc"), opened.videos.label, opened.playlists.label, opened.subscriptionLabel);
    showTab(opened.videos);
  };

  const setSubscribed = async (isSubscribed) => {
    const changed = channel;
    if (changed.isSubscribed !== !isSubscribed) return;

    changed.isSubscribed = undefined; // unknown until YouTube answers
    changed.subscriptionLabel.textContent = isSubscribed ? "Subscribing" : "Unsubscribing";
    changed.subscriptionLabel.dataset.key = "-";
    tellyErrors.clear("Subscription");

    try {
      await tellyYouTube.setSubscribed(changed.id, isSubscribed);
      changed.isSubscribed = isSubscribed;
    } catch (error) {
      changed.isSubscribed = !isSubscribed;
      tellyErrors.add("Subscription", error.message);
    }

    showSubscription(changed);
  };

  const leavePlayback = () => {
    const { list, index, video } = playback.leave();
    if (list === grid.list) grid.focus(index);
    return video;
  };

  const search = () => {
    const query = searchBox.value.trim();
    if (!query) return;

    let list = null;
    if (channel) list = tellyLists.searchChannel(channel.found, query);
    else if (openTab.name === "History") list = tellyLists.searchHistory(query);
    else list = tellyLists.search(query);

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
    const tabRows = tabs.map(({ key, name }) => ({ key, label: name }));
    const mainRows = [
      ...(isSearching() ? [] : [...tabRows, { key: "a", label: "Analytics" }]),
      { key: "c", label: "Channel" },
      ...(isSearching() ? [{ key: "esc", label: "Leave search" }] : []),
    ];
    const channelRows = channel && [
      { key: "v", label: "Videos" },
      { key: "p", label: "Playlists" },
      { key: channel.subscriptionLabel.dataset.key, label: channel.subscriptionLabel.textContent },
      { key: "esc", label: `Back to ${mainTab.name}` },
    ];
    const gridRows = [
      ...(channelRows ?? mainRows),
      { key: "←  ↓  ↑  →", label: "Move" },
      { key: "h  j  k  l", label: "Move" },
      { key: "Enter", label: "Play" },
    ];
    const analyticsRows = analytics && [
      ...tabRows,
      { key: "esc", label: `Back to ${mainTab.name}` },
      { key: "↓  ↑", label: "Scroll" },
      { key: "j  k", label: "Scroll" },
    ];

    const rows = playback.isOpen()
      ? [
          { key: "Space  k", label: "Pause" },
          { key: "←  →", label: "Seek 5 seconds" },
          { key: "j  l", label: "Seek 10 seconds" },
          { key: "0-9", label: "Jump to 0–90%" },
          { key: "↑  ↓", label: "Volume" },
          { key: "m", label: "Mute" },
          { key: "<  >", label: "Speed" },
          { key: "Shift-N", label: "Next video" },
          { key: "Shift-P", label: "Previous video" },
          { key: "c", label: "Channel" },
          { key: "s", label: "Settings" },
          { key: "t", label: "Stats" },
          { key: "Ctrl-A", label: "Accounts" },
          { key: "esc", label: "Back to the list" },
        ]
      : [
          ...(analyticsRows ?? gridRows),
          { key: "/", label: "Search" },
          ...(errorLabel.hidden ? [] : [{ key: "e", label: "Error log" }]),
          { key: "Ctrl-A", label: "Accounts" },
        ];

    popup.toggle("Keybinds", () => [{ rows }]);
  };

  const directions = { h: "ArrowLeft", j: "ArrowDown", k: "ArrowUp", l: "ArrowRight" };

  const gridKeys = {
    "/": () => searchBox.select(),
    "?": toggleKeybinds,
    e: toggleErrorLog,
    ArrowLeft: () => grid.move(-1, 0),
    ArrowRight: () => grid.move(1, 0),
    ArrowUp: () => grid.move(0, -1),
    ArrowDown: () => grid.move(0, 1),
    Enter: () => {
      const video = grid.list.videos[grid.focusedIndex()];
      if (!video) return;

      if (video.isPlaylist) playback.play(tellyLists.playlist(video.id), 0);
      else playback.play(grid.list, grid.focusedIndex());
    },
    Escape: () => showMainTab(mainTab),
  };

  const listKeys = {
    ...gridKeys,
    1: () => switchTab(tabs[0]),
    2: () => switchTab(tabs[1]),
    3: () => switchTab(tabs[2]),
    a: openAnalytics,
    c: () => {
      if (grid.list.videos.length) openChannel(grid.list.videos[grid.focusedIndex()]);
    },
  };

  const channelKeys = {
    ...gridKeys,
    v: () => showTab(channel.videos),
    p: () => showTab(channel.playlists),
    s: () => setSubscribed(true),
    u: () => setSubscribed(false),
  };

  const analyticsKeys = {
    "/": () => searchBox.select(),
    "?": toggleKeybinds,
    e: toggleErrorLog,
    1: () => switchTab(tabs[0]),
    2: () => switchTab(tabs[1]),
    3: () => switchTab(tabs[2]),
    ArrowUp: () => analytics.scroll(-1),
    ArrowDown: () => analytics.scroll(1),
    Escape: () => showMainTab(mainTab),
  };

  const searchKeys = {
    Enter: search,
    Escape: () => showMainTab(mainTab),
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
    N: playback.playNext,
    P: playback.playPrevious,
    c: () => {
      const video = leavePlayback();
      if (video) openChannel(video);
    },
    Escape: leavePlayback,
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
    const viewedListKeys = channel ? channelKeys : listKeys;
    const mainKeys = analytics ? analyticsKeys : viewedListKeys;
    const listOrSearchKeys = typing ? searchKeys : mainKeys;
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

  let lastActivity = Date.now();

  for (const name of ["keydown", "wheel"]) {
    window.addEventListener(name, () => (lastActivity = Date.now()), { capture: true, passive: true });
  }

  window.addEventListener("keydown", handleKey, true);

  const handleInactivity = () => {
    if (Date.now() - lastActivity < 3 * 60 * 60 * 1000) return;

    lastActivity = Infinity; // acts once, then waits for the user to come back

    if (playback.isOpen()) {
      const musicTab = tabs.find(({ name }) => name === "Music");
      if (playback.readList() !== musicTab.grid?.list) playback.pause();
      return;
    }

    for (const tab of tabs) tab.grid = null;
    showMainTab(mainTab);
  };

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
    showMainTab(tabs.find((tab) => tab.name === config.defaultTab));
    setInterval(handleInactivity, 60 * 1000);
  };

  document.addEventListener("telly-config", start, { once: true });

  tellyYouTube.isSignedIn().then((signedIn) => {
    if (!signedIn) toggleAccounts();
  });
})();
