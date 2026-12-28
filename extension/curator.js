import { askAi, hasApiKey } from "./ai.js";

const answerSchema = (properties) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

export const readPlays = async () => {
  const stored = Object.entries(await chrome.storage.local.get(null));
  const plays = stored.filter(([key]) => key.startsWith("play:")).map(([, play]) => play);

  return plays.toSorted((first, second) => first.time - second.time);
};

const describeTaste = (listName, interests, plays) => {
  const interestLines = Object.entries(interests[listName]).map(([name, description]) => `- ${name}: ${description}`);
  const verdictLines = plays
    .filter((play) => play.verdict && play.isMusic === (listName === "music"))
    .slice(-100)
    .map(
      ({ title, channel, result, verdict }) =>
        `- "${title}" by ${channel}. Played: ${result}. Held interest: ${verdict.held} Lost interest: ${verdict.lost}`,
    );

  return [
    `The user's ${listName} interests:`,
    ...(interestLines.length ? interestLines : ["- None given"]),
    "",
    "What the user played lately, oldest first. Most means they watched it. Some means they got bored, which is the negative signal. Little only means they didn't want it at that moment.",
    ...(verdictLines.length ? verdictLines : ["- Nothing yet"]),
  ].join("\n");
};

const describeVideos = (videos) =>
  videos
    .map(({ title, channel, duration, details, interest }, index) => {
      const facts = [channel, duration || "unknown length", ...details, interest && `found for ${interest}`];
      return `${index + 1}. ${title} | ${facts.filter(Boolean).join(" | ")}`;
    })
    .join("\n");

const guides = {
  videos: {
    Recommended:
      "These are YouTube's recommendations. Choose the interesting ones. Leave out highly polarised, scaremongering, clickbait and attention-hogging videos.",
    Subscription: "These are from channels the user subscribes to. Choose the ones the user may find interesting.",
    Interests:
      "These were found by searching for the user's interests. Choose the ones that fit the interest they were found for. Prefer new content, and creators the user may not know.",
  },
  music: {
    Recommended:
      "These are YouTube Music's recommendations. Choose music that the user has listened to before, or that is close to it.",
    Subscription:
      "These are from channels the user subscribes to. Choose only new music and the latest releases. Leave out everything that isn't music.",
    Interests:
      "These were found by searching for the user's music interests. Choose the music that fits the interest it was found for. Lean on creators the user may not follow.",
  },
};

const orders = {
  videos: "Put the best first.",
  music: "Order them so that long mixes and live sets alternate with single songs, as far as there are both.",
};

export const planSearches = async (listName, { interests, ...service }) => {
  const names = Object.keys(interests[listName]);
  if (!names.length) return [];

  const search = answerSchema({ interest: { type: "string", enum: names }, query: { type: "string" } });
  const { searches } = await askAi(
    service,
    "You find YouTube videos for one user. Write three different YouTube search queries for each interest. Make them specific, and use what the user played to steer them. Aim for new content and lesser-known creators.",
    `Today is ${new Date().toDateString()}.\n\n${describeTaste(listName, interests, await readPlays())}`,
    answerSchema({ searches: { type: "array", items: search } }),
  );

  return searches;
};

export const choose = async ({ listName, candidates }, { interests, ...service }) => {
  const plays = await readPlays();

  // YouTube marks every video in its history with a progress bar.
  const isWatched = ({ id, playedPercent }) => {
    const earlier = plays.filter((play) => play.id === id);
    return earlier.length ? earlier.some(({ result }) => result !== "little") : playedPercent > 0;
  };

  const videos = listName === "videos" ? candidates.filter((video) => !isWatched(video)) : candidates;
  if (!videos.length) return [];

  const { chosen } = await askAi(
    service,
    `You choose what one user sees in their YouTube app. ${guides[listName][videos[0].source]} Answer with the numbers of the videos you choose. ${orders[listName]} Choose none when none fit.`,
    `${describeTaste(listName, interests, plays)}\n\nThe videos:\n${describeVideos(videos)}`,
    answerSchema({ chosen: { type: "array", items: { type: "integer" } } }),
  );

  return chosen.flatMap((number) => videos[number - 1]?.id ?? []);
};

export const chooseNext = async ({ video, candidates }, { interests, ...service }) => {
  const { next } = await askAi(
    service,
    "You choose what one user hears next, and keep the same vibe. After a long mix or live set, choose a similar long one. After a single song, choose a single song in the same sub-genre. Leave out everything that isn't music. Answer with the number of one video.",
    `${describeTaste("music", interests, await readPlays())}\n\nPlaying now:\n${describeVideos([video])}\n\nThe videos to choose from:\n${describeVideos(candidates)}`,
    answerSchema({ next: { type: "integer" } }),
  );

  return candidates[next - 1]?.id;
};

const judge = ({ playedSeconds, duration, isMusic }) => {
  if (playedSeconds > 0.7 * duration) return "most";
  if (isMusic && playedSeconds >= 30 * 60) return "most";

  const isLittle = duration >= 10 * 60 ? playedSeconds < 5 * 60 : playedSeconds < 0.5 * duration;
  return isLittle ? "little" : "some";
};

export const recordPlay = async ({ transcript, description, ...play }, { interests, ...service }) => {
  const key = `play:${Date.now()}`;
  const record = { ...play, time: Date.now(), result: judge(play) };
  await chrome.storage.local.set({ [key]: record });

  if (!(await hasApiKey())) return;

  const minutes = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
  const meanings = {
    little: "The user didn't want it at that moment.",
    some: "The user got bored.",
    most: "The user watched it.",
  };

  const verdict = await askAi(
    service,
    "You learn what holds one user's interest on YouTube. Compare how much of the video they played with what it contains. Say in one short sentence each what held their interest and what lost it. Answer with an empty string where nothing did, or where you can't tell.",
    [
      `"${play.title}" by ${play.channel}`,
      `Played ${minutes(play.playedSeconds)} of ${minutes(play.duration)}, and stopped at ${minutes(play.stoppedAt)}. ${meanings[record.result]}`,
      "",
      ...(transcript ? ["Transcript, by minute:", transcript] : ["No transcript. Description:", description]),
    ].join("\n"),
    answerSchema({ held: { type: "string" }, lost: { type: "string" } }),
  );

  await chrome.storage.local.set({ [key]: { ...record, verdict } });
};
