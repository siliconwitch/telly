// telly runs in the page's own world, which can't message the extension.
const request = async (message, eventName) => {
  const detail = await chrome.runtime.sendMessage(message);
  document.dispatchEvent(new CustomEvent(eventName, { detail }));
};

document.addEventListener("telly-save-api-key", ({ detail }) => {
  request({ name: "saveApiKey", value: detail }, "telly-api-key-ending");
});

document.addEventListener("telly-record-play", ({ detail }) => {
  request({ name: "recordPlay", value: detail }, "telly-play-recorded");
});

document.addEventListener("telly-read-plays", () => {
  request({ name: "plays" }, "telly-plays");
});

document.addEventListener("telly-ask-curator", async ({ detail: { id, name, value } }) => {
  const answer = await chrome.runtime.sendMessage({ name, value });
  document.dispatchEvent(new CustomEvent("telly-curator-answer", { detail: { id, ...answer } }));
});

request({ name: "config" }, "telly-config");
request({ name: "apiKeyEnding" }, "telly-api-key-ending");
