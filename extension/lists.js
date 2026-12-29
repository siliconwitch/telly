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
      if (result.value.failure) throw result.value.failure;

      taken.push(result.value);
    }

    return taken;
  };

  const blend = async function* (openSources) {
    const sources = Object.entries(openSources).map(([name, open]) => {
      tellyErrors.clear(name);
      return { name, open, videos: open(), failure: null, roundsToSkip: 0 };
    });

    const readNext = async (source) => {
      if (source.roundsToSkip) {
        source.roundsToSkip -= 1;
        return undefined;
      }

      if (source.failure) {
        tellyErrors.clear(source.name);
        source.failure = null;
        source.videos = source.open();
      }

      try {
        const { value } = await source.videos.next();
        return value;
      } catch (error) {
        source.failure = error;
        source.roundsToSkip = 30; // a retry can cost an AI request
        return undefined;
      }
    };

    while (true) {
      const failuresBefore = sources.map(({ failure }) => failure);
      const round = await Promise.all(sources.map(readNext));
      const videos = round.filter(Boolean);
      const failed = sources.filter(({ failure }) => failure);

      if (!videos.length) {
        if (!failed.length) return;

        for (const source of failed) source.roundsToSkip = 0;
        yield { failure: failed[0].failure }; // a throw would end the generator, and a new one repeats every AI request
        continue;
      }

      for (const source of failed) {
        if (!failuresBefore.includes(source.failure)) tellyErrors.add(source.name, `${source.name}: ${source.failure.message}`);
      }

      yield* videos;
    }
  };

  const curate = async function* (listName, videos, sourceName, report) {
    let emptyChoices = 0;

    try {
      // Without a limit, a source with nothing that fits would hold up the list and keep spending.
      while (emptyChoices < 3) {
        report(sourceName, `fetching ${sourceName}`);
        const candidates = await take(videos, 30);
        if (!candidates.length) return;

        report(sourceName, `filtering ${sourceName}`);
        const ids = await askCurator("choose", { listName, candidates });
        report(sourceName, null);
        emptyChoices = ids.length ? 0 : emptyChoices + 1;
        yield* ids.map((id) => candidates.find((video) => video.id === id));
      }
    } finally {
      report(sourceName, null);
    }
  };

  const findInterests = async function* (listName, report) {
    report("interests", "planning searches for interests");
    const searches = await askCurator("planSearches", listName);
    report("interests", "searching for interests");

    yield* blend(
      Object.fromEntries(
        searches.map(({ interest, query }) => [
          `Search for "${query}"`,
          () => label("Interests", tellyYouTube.search(query), interest),
        ]),
      ),
    );
  };

  const openVideos = async function* (report) {
    const openFeed = () => label("Recommended", tellyYouTube.feed());
    const openSubscriptions = () => label("Subscription", tellyYouTube.subscriptions());

    if (await askCurator("hasApiKey")) {
      yield* blend({
        "Videos feed": () => curate("videos", openFeed(), "feed", report),
        "Videos subscriptions": () => curate("videos", openSubscriptions(), "subscriptions", report),
        "Videos interests": () => curate("videos", findInterests("videos", report), "interests", report),
      });
    } else {
      yield* blend({ "Videos feed": openFeed, "Videos subscriptions": openSubscriptions });
    }
  };

  const openMusic = async function* (report) {
    const openHome = () => label("Recommended", tellyYouTube.musicHome());
    const openSubscriptions = () => label("Subscription", tellyYouTube.subscriptions());

    if (await askCurator("hasApiKey")) {
      yield* blend({
        "Music interests": () => curate("music", findInterests("music", report), "interests", report),
        "Music subscriptions": () => curate("music", openSubscriptions(), "subscriptions", report),
        "YouTube Music home page": () => curate("music", openHome(), "YouTube Music", report),
      });
    } else {
      yield* openHome();
    }
  };

  const inChannel = (channel, openSource) =>
    async function* () {
      yield* openSource(await channel);
    };

  const create = (name, openSource, { continuesVibe = false } = {}) => {
    const videos = [];
    const ids = new Set();
    const chained = new Set();
    const steps = new Map();
    let showProgress = () => {};

    const report = (sourceName, step) => {
      if (step) steps.set(sourceName, step);
      else steps.delete(sourceName);

      showProgress([...steps.values()]);
    };

    const onProgress = (newShowProgress) => {
      showProgress = newShowProgress;
    };

    let source = openSource(report);

    const more = async (count) => {
      const added = [];
      tellyErrors.clear(name);

      try {
        while (added.length < count) {
          const result = await source.next();
          if (result.done) break;

          if (result.value.failure) {
            tellyErrors.add(name, result.value.failure.message);
            break;
          }

          if (ids.has(result.value.id)) continue;

          ids.add(result.value.id);
          videos.push(result.value);
          added.push(result.value);
        }
      } catch (error) {
        source = openSource(report); // a generator that throws never yields again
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

    return { videos, more, next, onProgress };
  };

  return {
    videos: () => create("Videos", openVideos),
    music: () => create("Music", openMusic, { continuesVibe: true }),
    history: () => create("History", tellyYouTube.history),
    search: (query) => create("Search", () => tellyYouTube.search(query)),
    searchHistory: (query) => create("Search", () => tellyYouTube.searchHistory(query)),
    uploads: (channel) => create("Channel videos", inChannel(channel, ({ id }) => tellyYouTube.uploads(id))),
    playlists: (channel) => create("Channel playlists", inChannel(channel, tellyYouTube.playlists)),
    playlist: (id) => create("Playlist", () => tellyYouTube.playlist(id)),
    searchChannel: (channel, query) =>
      create("Search", inChannel(channel, ({ id }) => tellyYouTube.searchChannel(id, query))),
  };
})();
