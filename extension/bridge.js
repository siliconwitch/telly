// telly runs in the page's own world, which can't message the extension.
const request = async (message, eventName) => {
  const detail = await chrome.runtime.sendMessage(message);
  document.dispatchEvent(new CustomEvent(eventName, { detail }));
};

document.addEventListener("telly-save-api-key", ({ detail }) => {
  request({ name: "saveApiKey", value: detail }, "telly-api-key-ending");
});

request({ name: "config" }, "telly-config");
request({ name: "apiKeyEnding" }, "telly-api-key-ending");
