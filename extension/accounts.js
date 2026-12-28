const tellyAccounts = (() => {
  const open = () => {
    const signIn = {
      heading: "Google account",
      rows: [{ label: "Sign in", choose: () => location.assign(tellyYouTube.signInUrl) }],
    };
    let sections = [{ heading: "Loading", rows: [] }, signIn];

    const load = async () => {
      const signedIn = await tellyYouTube.isSignedIn();

      if (!signedIn) {
        sections = [signIn];
        return;
      }

      try {
        const accounts = await tellyYouTube.accounts();
        sections = accounts.map(({ email, channels }) => ({
          heading: email,
          rows: channels.map((channel) => ({
            label: channel.name,
            value: channel.active ? "Active" : channel.handle,
            choose: () => location.assign(channel.switchUrl),
          })),
        }));
      } catch (error) {
        sections = [{ heading: error.message, rows: [] }];
      }

      sections.push(signIn);
    };

    load();
    return () => sections;
  };

  return { open };
})();
