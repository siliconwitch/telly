import { hasApiKey } from "./ai.js";
import { choose, chooseNext, planSearches, readPlays, recordPlay } from "./curator.js";
import { parse } from "./smol-toml/dist/index.js";

const readConfig = async () => {
  // An extension can't look up the home directory, so this tries every one that Chromium lists on Linux, macOS and Windows.
  const requests = ["file:///home/", "file:///Users/", "file:///C:/Users/"].map(async (parent) => {
    const listing = await fetch(parent);
    const rows = (await listing.text()).matchAll(/addRow\("[^"]*","([^"]*)"/g);

    return Promise.any([...rows].map(([, name]) => fetch(`${parent}${name}/.config/telly/config.toml`)));
  });

  const file = await Promise.any(requests).catch(() => null);
  const settings = file ? parse(await file.text()) : {};
  const { default_tab: defaultTab = "Videos", quality = "auto", grid = "4x3", interests = {}, ai = {}, theme = {} } = settings;
  const { endpoint = "https://api.anthropic.com/v1/chat/completions", model = "claude-haiku-5-5" } = ai;

  if (!["Videos", "Music"].includes(defaultTab)) throw new Error('default_tab must be "Videos" or "Music"');

  const gridSize = /^([1-9])x([1-9])$/.exec(grid);

  if (!gridSize) throw new Error('grid must be columns x rows, from 1 to 9 each, such as "4x3"');

  if (theme.wallpaper) {
    const image = await fetch(new URL(theme.wallpaper, file.url)).catch(() => {
      throw new Error(`telly found no wallpaper at ~/.config/telly/${theme.wallpaper}`);
    });

    // The page can't load a file, and a message carries only JSON.
    theme.wallpaper = new Uint8Array(await image.arrayBuffer()).toBase64();
  }

  return {
    defaultTab,
    quality,
    columns: Number(gridSize[1]),
    rows: Number(gridSize[2]),
    interests: { videos: {}, music: {}, ...interests },
    endpoint,
    model,
    theme,
  };
};

let config = null;

const readApiKeyEnding = async () => {
  const { apiKey = "" } = await chrome.storage.local.get("apiKey");
  return apiKey.slice(-4);
};

const curate = (work) => async (value) => {
  try {
    config ??= readConfig(); // Chromium stops an idle service worker, which forgets the config
    return { answer: await work(value, await config) };
  } catch (error) {
    return { error: error.message };
  }
};

const answers = {
  config: () => {
    config = readConfig();

    return config.then(
      (config) => ({ config }),
      (error) => ({ error: error.message }),
    );
  },
  hasApiKey: curate(hasApiKey),
  planSearches: curate(planSearches),
  choose: curate(choose),
  chooseNext: curate(chooseNext),
  recordPlay: curate(recordPlay),
  plays: readPlays,
  apiKeyEnding: readApiKeyEnding,
  saveApiKey: async (apiKey) => {
    await chrome.storage.local.set({ apiKey });
    return readApiKeyEnding();
  },
};

chrome.runtime.onMessage.addListener(({ name, value }, sender, answer) => {
  answers[name](value).then(answer);

  return true; // keeps the channel open for the answer
});
