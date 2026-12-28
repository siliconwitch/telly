const tellyYouTube = (() => {
  const pageReady = new Promise((resolve) => {
    document.addEventListener("DOMContentLoaded", resolve, { once: true });
  });

  const isSignedIn = async () => {
    await pageReady;
    return ytcfg.get("LOGGED_IN");
  };

  const request = async (endpoint, body) => {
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

    const response = await fetch(`/youtubei/v1/${endpoint}?prettyPrint=false`, {
      method: "POST",
      headers,
      body: JSON.stringify({ context: ytcfg.get("INNERTUBE_CONTEXT"), ...body }),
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
  };

  const videos = async function* (endpoint, body) {
    while (body) {
      const response = await request(endpoint, body);

      for (const [kind, item] of find(response, ...Object.keys(parsers))) {
        const video = parsers[kind](item);
        if (video) yield video;
      }

      const token = findFirst(findFirst(response, "continuationItemRenderer"), "continuationCommand")?.token;
      body = token && { continuation: token };
    }
  };

  const feed = () => videos("browse", { browseId: "FEwhat_to_watch" });

  const feedFilter = async function* (name) {
    const response = await request("browse", { browseId: "FEwhat_to_watch" });
    const filter = [...find(response, "chipCloudChipRenderer")]
      .map(([, chip]) => chip)
      .find((chip) => plainText(chip.text) === name);

    if (!filter) throw new Error(`YouTube's feed has no ${name} filter right now`);

    yield* videos("browse", { continuation: findFirst(filter, "continuationCommand").token });
  };

  const subscriptions = () => videos("browse", { browseId: "FEsubscriptions" });
  const history = () => videos("browse", { browseId: "FEhistory" });
  const search = (query) => videos("search", { query });
  const searchHistory = (query) => videos("browse", { browseId: "FEhistory", query });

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

  return { feed, feedFilter, subscriptions, history, search, searchHistory, isSignedIn, signInUrl, signOutUrl, accounts, findPlayer };
})();
