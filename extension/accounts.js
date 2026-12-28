const tellyAccounts = (() => {
  const open = () => {
    let sections = [{ heading: "Loading", rows: [] }];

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
    return () => sections;
  };

  return { open };
})();
