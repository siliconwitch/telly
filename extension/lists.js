const tellyLists = (() => {
  let lastRequest = 0;

  const askCurator = (name, value) =>
    new Promise((resolve, reject) => {
      lastRequest += 1;
      const id = lastRequest;

      const receive = ({ detail }) => {
        if (detail.id !== id) return;

        document.removeEventListener("telly-curator-answer", receive);
        if (detail.error) reject(new Error(detail.error));
        else resolve(detail.answer);
      };

      document.addEventListener("telly-curator-answer", receive);
      document.dispatchEvent(new CustomEvent("telly-ask-curator", { detail: { id, name, value } }));
    });

  const label = async function* (source, videos, interest) {
    for await (const video of videos) yield { ...video, source, interest };
  };

  const take = async (videos, count) => {
    const taken = [];

    while (taken.length < count) {
      const result = await videos.next();
      if (result.done) break;
      taken.push(result.value);
    }

    return taken;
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

  const curate = async function* (listName, videos) {
    let emptyChoices = 0;

    // Without a limit, a source with nothing that fits would hold up the list and keep spending.
    while (emptyChoices < 3) {
      const candidates = await take(videos, 30);
      if (!candidates.length) return;

      const ids = await askCurator("choose", { listName, candidates });
      emptyChoices = ids.length ? 0 : emptyChoices + 1;
      yield* ids.map((id) => candidates.find((video) => video.id === id));
    }
  };

  const findInterests = async function* (listName) {
    const searches = await askCurator("planSearches", listName);
    yield* blend(...searches.map(({ interest, query }) => label("Interests", tellyYouTube.search(query), interest)));
  };

  const openVideos = async function* () {
    const feed = label("Recommended", tellyYouTube.feed());
    const subscriptions = label("Subscription", tellyYouTube.subscriptions());

    if (await askCurator("hasApiKey")) {
      yield* blend(curate("videos", feed), curate("videos", subscriptions), curate("videos", findInterests("videos")));
    } else {
      yield* blend(feed, subscriptions);
    }
  };

  const openMusic = async function* () {
    const home = label("Recommended", tellyYouTube.musicHome());
    const subscriptions = label("Subscription", tellyYouTube.subscriptions());

    if (await askCurator("hasApiKey")) {
      yield* blend(curate("music", findInterests("music")), curate("music", subscriptions), curate("music", home));
    } else {
      yield* home;
    }
  };

  const create = (name, openSource, { continuesVibe = false } = {}) => {
    const videos = [];
    const ids = new Set();
    const chained = new Set();
    let source = openSource();

    const more = async (count) => {
      const added = [];
      tellyErrors.clear(name);

      try {
        while (added.length < count) {
          const result = await source.next();
          if (result.done) break;
          if (ids.has(result.value.id)) continue;

          ids.add(result.value.id);
          videos.push(result.value);
          added.push(result.value);
        }
      } catch (error) {
        source = openSource(); // a generator that throws never yields again
        tellyErrors.add(name, error.message);
      }

      return added;
    };

    const next = async (video) => {
      const errorSource = `What plays after ${name}`;
      tellyErrors.clear(errorSource);

      try {
        if (continuesVibe && (await askCurator("hasApiKey"))) {
          chained.add(video.id);
          const related = await take(tellyYouTube.related(video.id), 20);
          const candidates = related.filter(({ id }) => !chained.has(id));
          const chosen = await askCurator("chooseNext", { video, candidates });
          return candidates.find(({ id }) => id === chosen);
        }
      } catch (error) {
        tellyErrors.add(errorSource, error.message);
        return undefined;
      }

      if (video === videos.at(-1)) await more(1);
      return videos[videos.indexOf(video) + 1];
    };

    return { videos, more, next };
  };

  return {
    videos: () => create("Videos", openVideos),
    music: () => create("Music", openMusic, { continuesVibe: true }),
    history: () => create("History", tellyYouTube.history),
    search: (query) => create("Search", () => tellyYouTube.search(query)),
    searchHistory: (query) => create("Search", () => tellyYouTube.searchHistory(query)),
  };
})();
