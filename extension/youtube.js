const tellyYouTube = (() => {
  const pageReady = new Promise((resolve) => {
    document.addEventListener("DOMContentLoaded", resolve, { once: true });
  });

  const isSignedIn = async () => {
    await pageReady;
    return ytcfg.get("LOGGED_IN");
  };

  const musicClient = { clientName: "WEB_REMIX", clientVersion: "1.20261201.01.00" };

  const request = async (endpoint, body, client) => {
    await pageReady;

    const seconds = Math.floor(Date.now() / 1000);
    const cookie = document.cookie.match(/(?:^|; )(?:SAPISID|__Secure-3PAPISID)=([^;]+)/)?.[1];
    const digest = await crypto.subtle.digest(
      "SHA-1",
      new TextEncoder().encode(`${seconds} ${cookie} ${location.origin}`),
    );
    const hash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");

    const headers = {
      "Content-Type": "application/json",
      Authorization: `SAPISIDHASH ${seconds}_${hash}`,
      "X-Origin": location.origin,
      "X-Goog-AuthUser": String(ytcfg.get("SESSION_INDEX") ?? 0),
    };

    // Without this header, YouTube answers a brand channel with the owner's personal account.
    const channel = ytcfg.get("DELEGATED_SESSION_ID");
    if (channel) headers["X-Goog-PageId"] = channel;

    const pageContext = ytcfg.get("INNERTUBE_CONTEXT");
    const context = { ...pageContext, client: { ...pageContext.client, ...client } };

    const response = await fetch(`/youtubei/v1/${endpoint}?prettyPrint=false`, {
      method: "POST",
      headers,
      body: JSON.stringify({ context, ...body }),
    }).catch(() => {
      throw new Error("YouTube can't be reached. Check the network connection.");
    });

    if (!response.ok) throw new Error(`YouTube returned ${response.status} for ${endpoint}`);

    return response.json();
  };

  const find = function* (node, ...keys) {
    if (!node || typeof node !== "object") return;

    for (const [key, value] of Object.entries(node)) {
      if (keys.includes(key)) yield [key, value];
      else yield* find(value, ...keys);
    }
  };

  const findFirst = (node, key) => find(node, key).next().value?.[1];

  const plainText = (text) => text?.simpleText ?? text?.runs?.map((run) => run.text).join("") ?? "";

  const parseMusic = (id, title, runs, thumbnails) => {
    const separators = [-1, ...runs.keys().filter((index) => runs[index].text === " • "), runs.length];
    const parts = separators.slice(1).map((end, index) => runs.slice(separators[index] + 1, end));

    // The artist comes first or follows the kind, such as "Song", which has no link.
    const artistIndex = Math.max(0, parts.findIndex((part) => part.some((run) => run.navigationEndpoint)));
    const facts = parts.slice(artistIndex + 1).map((part) => plainText({ runs: part }));
    const isDuration = (fact) => /^\d+(:\d\d)+$/.test(fact);

    return {
      id,
      thumbnail: thumbnails.at(-1).url.replace(/=w\d+-h\d+/, "=w544-h544"),
      title,
      channel: plainText({ runs: parts[artistIndex] }),
      details: facts.filter((fact) => !isDuration(fact)),
      duration: facts.find(isDuration),
      playedPercent: 0,
    };
  };

  const parsers = {
    lockupViewModel: (item) => {
      if (item.contentType !== "LOCKUP_CONTENT_TYPE_VIDEO") return null;

      const metadata = item.metadata.lockupMetadataViewModel;
      const rows = metadata.metadata?.contentMetadataViewModel?.metadataRows ?? [];
      const parts = rows.flatMap((row) => row.metadataParts ?? []).filter((part) => part.text?.content);

      // YouTube splits the channels of a collaboration into parts, and hides the delimiter between them.
      const channelEnd = parts.findIndex((part) => !part.hideDelimiter) + 1;
      const channelParts = parts.slice(0, channelEnd);

      // Only the view count has a leading icon.
      const detailParts = parts
        .slice(channelEnd)
        .toSorted((first, second) => Boolean(first.leadingIcon) - Boolean(second.leadingIcon));

      return {
        id: item.contentId,
        thumbnail: item.contentImage.thumbnailViewModel.image.sources.at(-1).url,
        title: metadata.title.content,
        channel: channelParts.map((part) => part.text.content).join(" "),
        details: detailParts.map((part) => part.text.content),
        duration: findFirst(item.contentImage, "thumbnailBadgeViewModel")?.text,
        playedPercent: findFirst(item.contentImage, "thumbnailOverlayProgressBarViewModel")?.startPercent ?? 0,
      };
    },
    videoRenderer: (item) => ({
      id: item.videoId,
      thumbnail: item.thumbnail.thumbnails.at(-1).url,
      title: plainText(item.title),
      channel: plainText(item.ownerText),
      details: [plainText(item.publishedTimeText), plainText(item.shortViewCountText)].filter(Boolean),
      duration: plainText(item.lengthText),
      playedPercent: findFirst(item.thumbnailOverlays, "thumbnailOverlayResumePlaybackRenderer")?.percentDurationWatched ?? 0,
    }),
    shortsLockupViewModel: () => null, // telly leaves out Shorts
    // Albums and playlists have no video of their own.
    musicTwoRowItemRenderer: (item) => {
      const id = item.navigationEndpoint?.watchEndpoint?.videoId;
      if (!id) return null;

      return parseMusic(id, plainText(item.title), item.subtitle?.runs ?? [], findFirst(item.thumbnailRenderer, "thumbnails"));
    },
    musicResponsiveListItemRenderer: (item) => {
      const id = item.playlistItemData?.videoId;
      if (!id) return null;

      const [title, facts] = item.flexColumns.map((column) => column.musicResponsiveListItemFlexColumnRenderer.text);
      return parseMusic(id, plainText(title), facts.runs ?? [], findFirst(item.thumbnail, "thumbnails"));
    },
  };

  const readItems = async function* (readers, endpoint, body, client) {
    const errorSource = `YouTube ${body.browseId ?? endpoint}`;
    tellyErrors.clear(errorSource);

    let hasKnownItems = false;
    let nextBody = body;

    while (nextBody) {
      const response = await request(endpoint, nextBody, client);

      // A video's page also holds its comments, which have next pages of their own.
      const list = findFirst(response, "secondaryResults") ?? response;

      for (const [kind, item] of find(list, ...Object.keys(readers))) {
        hasKnownItems = true;

        let read = null;
        try {
          read = readers[kind](item);
          if (read && !(read.id && read.title && read.thumbnail)) throw new Error("the ID, title or thumbnail is missing");
        } catch (error) {
          tellyErrors.add(errorSource, `telly skipped an item that it can't read from YouTube: ${error.message}`);
          continue;
        }

        if (read) yield read;
      }

      // Only an answer that lists something links to a video or shows a video's thumbnail.
      if (!hasKnownItems && /"watchEndpoint"|i\.ytimg\.com\/vi/.test(JSON.stringify(list))) {
        throw new Error("YouTube changed its format, so telly can't read this list");
      }

      const nextPage =
        findFirst(list, "continuationItemRenderer") ?? findFirst(list, "continuationItemViewModel");
      const token = findFirst(nextPage, "token") ?? findFirst(list, "nextContinuationData")?.continuation;
      nextBody = token && { continuation: token };
    }
  };

  const videos = (endpoint, body, client) => readItems(parsers, endpoint, body, client);

  const feed = () => videos("browse", { browseId: "FEwhat_to_watch" });

  const musicHome = () => videos("browse", { browseId: "FEmusic_home" }, musicClient);
  const related = (id) => videos("next", { videoId: id });
  const subscriptions = () => videos("browse", { browseId: "FEsubscriptions" });
  const history = () => videos("browse", { browseId: "FEhistory" });
  const search = (query) => videos("search", { query });
  const searchHistory = (query) => videos("browse", { browseId: "FEhistory", query });

  const findChannel = async (videoId) => {
    const response = await request("next", { videoId });
    const information = findFirst(response, "videoSecondaryInfoRenderer");
    const owner = findFirst(information, "videoOwnerRenderer");
    const id = findFirst(owner, "browseId");

    if (!id) throw new Error("YouTube returned no channel for this video");

    // A collaboration has a list of channels in place of the title, with the uploader first.
    const name = owner.title ? plainText(owner.title) : findFirst(owner, "listItemViewModel").title.content;

    return { id, name, isSubscribed: Boolean(findFirst(information, "subscribed")) };
  };

  const setSubscribed = async (channelId, isSubscribed) => {
    const endpoint = `subscription/${isSubscribed ? "subscribe" : "unsubscribe"}`;
    const response = await request(endpoint, { channelIds: [channelId] });

    // YouTube answers a signed-out user with a sign-in prompt, not an error.
    if (findFirst(response, "signInEndpoint")) throw new Error("Sign in to subscribe or unsubscribe");
  };

  const playlist = (id) => videos("browse", { browseId: `VL${id}` });

  // YouTube keeps a channel's uploads, newest first, in playlists with the channel's ID after another prefix than UC.
  // UU has every upload, UULF the videos and UULV the live streams. Nothing in UU marks a Short.
  const uploads = async function* (channelId) {
    const sources = ["UU", "UULF", "UULV"].map((prefix) => playlist(channelId.replace(/^UC/, prefix)));
    const idsWithoutShorts = new Set();

    while (true) {
      const [upload, video, liveStream] = await Promise.all(sources.map((videos) => videos.next()));
      if (upload.done) return;

      // All three have the same order, so an upload never comes later in UULF or UULV than in UU.
      idsWithoutShorts.add(video.value?.id).add(liveStream.value?.id);
      if (idsWithoutShorts.has(upload.value.id)) yield upload.value;
    }
  };

  // The params select the channel page's Playlists tab and its search.
  const playlists = (channel) => {
    const lockupViewModel = (item) => {
      if (item.contentType === "LOCKUP_CONTENT_TYPE_VIDEO") return null;

      return {
        id: item.contentId,
        isPlaylist: true,
        thumbnail: findFirst(item.contentImage, "sources").at(-1).url,
        title: item.metadata.lockupMetadataViewModel.title.content,
        channel: channel.name,
        details: [],
        duration: findFirst(item.contentImage, "thumbnailBadgeViewModel")?.text,
        playedPercent: 0,
      };
    };

    return readItems({ lockupViewModel }, "browse", { browseId: channel.id, params: "EglwbGF5bGlzdHPyBgQKAkIA" });
  };

  const searchChannel = (channelId, query) =>
    videos("browse", { browseId: channelId, params: "EgZzZWFyY2jyBgQKAloA", query });

  const signInUrl = `https://accounts.google.com/AddSession?${new URLSearchParams({
    service: "youtube",
    continue: `${location.origin}/signin?action_handle_signin=true&next=%2F`,
  })}`;

  const signOutUrl = "/logout";

  const accounts = async () => {
    const response = await fetch("/getAccountSwitcherEndpoint");
    if (!response.ok) throw new Error(`YouTube returned ${response.status} for the account list`);

    const text = await response.text();
    const data = JSON.parse(text.replace(/^\)\]\}'/, ""));

    return [...find(data, "accountSectionListRenderer")].map(([, section]) => ({
      email: plainText(findFirst(section, "googleAccountHeaderRenderer")?.email),
      channels: [...find(section, "accountItem")].map(([, item]) => {
        const switchUrl = new URL(findFirst(item, "signinUrl"), location.origin);
        switchUrl.searchParams.set("next", "/");

        return {
          icon: item.accountPhoto.thumbnails.at(-1).url,
          name: plainText(item.accountName),
          handle: plainText(item.channelHandle),
          active: item.isSelected,
          switchUrl,
        };
      }),
    }));
  };

  const findPlayer = async () => {
    while (!document.querySelector("#movie_player")?.loadVideoById) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    return document.querySelector("#movie_player");
  };

  const captionRequests = new Map();

  new PerformanceObserver((list) => {
    for (const { name } of list.getEntries()) {
      if (name.includes("/api/timedtext")) captionRequests.set(new URL(name).searchParams.get("v"), name);
    }
  }).observe({ type: "resource" });

  const transcript = async (player, id) => {
    if (!findFirst(player.getPlayerResponse(), "captionTracks")?.length) return "";

    // YouTube only answers a caption request with a token from its own player, so this makes the player send one.
    const hadSubtitles = player.isSubtitlesOn();

    if (!hadSubtitles) {
      player.classList.add("telly-reading-captions");
      player.toggleSubtitlesOn();
    }

    for (let tries = 0; tries < 50 && !captionRequests.has(id); tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    if (!hadSubtitles) {
      if (player.isSubtitlesOn()) player.toggleSubtitles();
      player.classList.remove("telly-reading-captions");
    }

    if (!captionRequests.has(id)) throw new Error("YouTube's player didn't request the captions");

    const url = new URL(captionRequests.get(id));
    url.searchParams.set("fmt", "json3");

    // YouTube refuses a caption request with an empty answer, not an error.
    const response = await fetch(url);
    const captions = await response.text();

    if (!captions.startsWith("{")) throw new Error("YouTube refused the caption request");

    const { events } = JSON.parse(captions);
    const minutes = Map.groupBy(
      events.filter((event) => event.segs),
      (event) => Math.floor(event.tStartMs / 60000),
    );

    return [...minutes]
      .map(([minute, spoken]) => {
        const words = spoken.flatMap((event) => event.segs.map((segment) => segment.utf8)).join(" ");
        return `${minute}:00 ${words.replace(/\s+/g, " ").trim()}`;
      })
      .join("\n");
  };

  return {
    feed,
    musicHome,
    subscriptions,
    history,
    search,
    searchHistory,
    findChannel,
    setSubscribed,
    playlist,
    uploads,
    playlists,
    searchChannel,
    related,
    isSignedIn,
    signInUrl,
    signOutUrl,
    accounts,
    findPlayer,
    transcript,
  };
})();
