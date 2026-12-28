const tellyAccounts = (() => {
  let apiKeyEnding = "";

  document.addEventListener("telly-api-key-ending", ({ detail }) => {
    apiKeyEnding = detail;
  });

  const saveApiKey = (apiKey) => {
    document.dispatchEvent(new CustomEvent("telly-save-api-key", { detail: apiKey }));
  };

  const open = (enterApiKey) => {
    let sections = [{ heading: "Loading: calling YouTube", rows: [] }];

    const load = async () => {
      const signedIn = await tellyYouTube.isSignedIn();

      if (!signedIn) {
        sections = [{ rows: [{ label: "Sign in", choose: () => location.assign(tellyYouTube.signInUrl) }] }];
        return;
      }

      try {
        const accounts = await tellyYouTube.accounts();
        const { email: currentEmail } = accounts.find(({ channels }) => channels.some((channel) => channel.active));

        sections = [
          ...accounts.map(({ channels }) => ({
            rows: channels.map((channel) => ({
              icon: channel.icon,
              label: channel.name,
              note: channel.handle,
              value: channel.active ? "✓ Current" : "",
              current: channel.active,
              choose: () => location.assign(channel.switchUrl),
            })),
          })),
          {
            rows: [
              { label: `Sign out of ${currentEmail}`, choose: () => location.assign(tellyYouTube.signOutUrl) },
            ],
          },
        ];
      } catch (error) {
        sections = [{ heading: error.message, rows: [] }];
      }
    };

    load();
    return () => [
      ...sections,
      { rows: [{ label: "AI API key", value: apiKeyEnding ? `…${apiKeyEnding}` : "Not set", choose: enterApiKey }] },
    ];
  };

  return { open, saveApiKey };
})();
