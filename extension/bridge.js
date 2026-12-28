// telly runs in the page's own world, which can't message the extension.
chrome.runtime.sendMessage("config").then((detail) => {
  document.dispatchEvent(new CustomEvent("telly-config", { detail }));
});
