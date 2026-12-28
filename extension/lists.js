const tellyLists = (() => {
  const label = async function* (source, videos) {
    for await (const video of videos) yield { ...video, source };
  };

  const blend = async function* (...sources) {
    while (true) {
      const results = await Promise.all(sources.map((source) => source.next()));
      if (results.every((result) => result.done)) return;

      for (const result of results) {
        if (!result.done) yield result.value;
      }
    }
  };

  const create = (source) => {
    const videos = [];
    const ids = new Set();

    const more = async (count) => {
      const added = [];

      while (added.length < count) {
        const result = await source.next();
        if (result.done) break;
        if (ids.has(result.value.id)) continue;

        ids.add(result.value.id);
        videos.push(result.value);
        added.push(result.value);
      }

      return added;
    };

    return { videos, more };
  };

  return {
    videos: () =>
      create(
        blend(label("Recommended", tellyYouTube.feed()), label("Subscription", tellyYouTube.subscriptions())),
      ),
    music: () => create(label("Recommended", tellyYouTube.feedFilter("Music"))),
    history: () => create(tellyYouTube.history()),
    search: (query) => create(tellyYouTube.search(query)),
    searchHistory: (query) => create(tellyYouTube.searchHistory(query)),
  };
})();
