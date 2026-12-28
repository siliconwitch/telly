import { parse } from "./smol-toml/dist/index.js";

const readConfig = async () => {
  // An extension can't look up the home directory, so this tries every one in Chromium's listing of /home.
  const listing = await fetch("file:///home/");
  const rows = (await listing.text()).matchAll(/addRow\("[^"]*","([^"]*)"/g);
  const requests = [...rows].map(([, name]) => fetch(`file:///home/${name}/.config/telly/config.toml`));

  const file = await Promise.any(requests).catch(() => null);
  const settings = file ? parse(await file.text()) : {};
  const { default_tab: defaultTab = "Videos", quality = "auto", grid = "4x3", theme = {} } = settings;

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

  return { defaultTab, quality, columns: Number(gridSize[1]), rows: Number(gridSize[2]), theme };
};

chrome.runtime.onMessage.addListener((message, sender, answer) => {
  readConfig().then(
    (config) => answer({ config }),
    (error) => answer({ error: error.message }),
  );

  return true; // keeps the channel open for the answer
});
