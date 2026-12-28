export const hasApiKey = async () => {
  const { apiKey } = await chrome.storage.local.get("apiKey");
  return Boolean(apiKey);
};

export const askAi = async ({ endpoint, model }, instructions, input, schema) => {
  const { apiKey } = await chrome.storage.local.get("apiKey");
  const { host } = new URL(endpoint);

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      "anthropic-dangerous-direct-browser-access": "true", // Anthropic refuses browsers without it
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: instructions },
        { role: "user", content: input },
      ],
      response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema } },
    }),
  }).catch(() => {
    throw new Error(`${host} can't be reached. Check the network connection and the endpoint.`);
  });

  if (!response.ok) throw new Error(`${host} returned ${response.status} for ${model}: ${await response.text()}`);

  const { choices } = await response.json();
  const [{ finish_reason: finishReason, message }] = choices;

  if (finishReason !== "stop") throw new Error(`${host} stopped ${model} before it finished: ${finishReason}`);

  return JSON.parse(message.content);
};
