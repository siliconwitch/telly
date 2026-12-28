const tellyPlayback = (() => {
  const playerQualities = {
    auto: "auto",
    "4320p": "highres",
    "2160p": "hd2160",
    "1440p": "hd1440",
    "1080p": "hd1080",
    "720p": "hd720",
    "480p": "large",
    "360p": "medium",
    "240p": "small",
    "144p": "tiny",
  };

  const create = () => {
    const element = document.createElement("div");
    element.className = "telly-player";
    element.hidden = true;

    let player = null;
    let defaultQuality = "auto";
    let list = null;
    let index = 0;
    let current = null;
    let upcoming = null;
    let hasApiKey = false;
    let transcriptRequested = false;
    let transcript = "";
    let playedSeconds = new Set();
    let lastTime = 0;
    let measure = null;
    let annotations = true;
    let sleepMinutes = 0;
    let sleepTimer = null;

    document.addEventListener("telly-api-key-ending", ({ detail }) => {
      hasApiKey = Boolean(detail);
    });

    document.addEventListener("telly-play-recorded", ({ detail }) => {
      if (detail.error) tellyErrors.add("Verdict", detail.error);
    });

    const trackPlay = () => {
      const isAd = player.classList.contains("ad-showing");
      const hasEnded = player.getPlayerState() === 0;
      if (element.hidden || isAd || hasEnded || player.getVideoData().video_id !== current.id) return;

      const time = player.getCurrentTime();
      const gap = time - lastTime;

      // A longer gap is a seek. A background tab only reports about once a second.
      if (gap > 0 && gap < 3) {
        for (let second = Math.floor(lastTime); second < time; second += 1) playedSeconds.add(second);
      }

      lastTime = time;
      if (!playedSeconds.size) return;

      upcoming ??= list.next(current);

      if (hasApiKey && !transcriptRequested) {
        transcriptRequested = true;
        const { id } = current;

        tellyYouTube.transcript(player, id).then((text) => {
          if (current.id === id) transcript = text;
        });
      }
    };

    const recordPlay = () => {
      if (!playedSeconds.size) return;

      const { microformat, videoDetails } = player.getPlayerResponse();
      const { id, title, channel } = current;

      const play = {
        id,
        title,
        channel,
        isMusic: microformat?.playerMicroformatRenderer?.category === "Music",
        duration: player.getDuration(),
        playedSeconds: playedSeconds.size,
        stoppedAt: Math.round(lastTime),
        description: videoDetails.shortDescription,
        transcript,
      };

      playedSeconds = new Set();
      tellyErrors.clear("Verdict");
      document.dispatchEvent(new CustomEvent("telly-record-play", { detail: play }));
    };

    window.addEventListener("pagehide", recordPlay);

    const playVideo = (video) => {
      current = video;
      if (list.videos.includes(video)) index = list.videos.indexOf(video);

      upcoming = null;
      transcriptRequested = false;
      transcript = "";
      playedSeconds = new Set();
      lastTime = 0;

      player.loadVideoById(video.id);
      measure?.restartAudioLevels();
      // YouTube forgets the quality each time a video loads.
      player.setPlaybackQualityRange(defaultQuality, defaultQuality);
      player.focus();
    };

    const playNext = async () => {
      const finished = current;
      recordPlay();

      const next = (await upcoming) ?? (await list.next(finished));
      if (element.hidden || current !== finished || !next) return;

      playVideo(next);
    };

    const play = async (newList, newIndex) => {
      list = newList;
      index = newIndex;
      element.hidden = false;

      if (!player) {
        player = await tellyYouTube.findPlayer();
        element.append(player);
        player.addEventListener("onStateChange", (state) => {
          if (state === 0 && !element.hidden) playNext();
        });
        player.querySelector("video").addEventListener("timeupdate", trackPlay);
      }

      if (!element.hidden) playVideo(list.videos[index]);
    };

    const setDefaultQuality = (name) => {
      defaultQuality = playerQualities[name];
    };

    const leave = () => {
      recordPlay();
      element.hidden = true;
      player?.stopVideo();
      return index;
    };

    const setSleepTimer = (minutes) => {
      sleepMinutes = minutes;
      clearTimeout(sleepTimer);
      if (!minutes) return;

      sleepTimer = setTimeout(() => {
        sleepMinutes = 0;
        player.pauseVideo();
      }, minutes * 60 * 1000);
    };

    const choice = (label, options, isCurrent, set, key) => {
      const current = options.findIndex((option) => isCurrent(option.value));

      return {
        key,
        label,
        value: options[current]?.name ?? "",
        change: (step) => {
          const next = Math.max(0, Math.min(current + step, options.length - 1));
          if (next !== current) set(options[next].value);
        },
      };
    };

    const toggle = (label, isOn, set) => {
      const options = [
        { name: "Off", value: false },
        { name: "On", value: true },
      ];

      return choice(label, options, (value) => value === isOn, set);
    };

    const readSettingRows = () => {
      const captionTracks = player.getPlayerResponse()?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
      const captionId = player.isSubtitlesOn() ? player.getOption("captions", "track")?.vss_id : undefined;
      const subtitles = [
        { name: "Off", value: undefined },
        ...captionTracks.map((track) => ({ name: track.name.simpleText ?? track.name.runs[0].text, value: track })),
      ];
      const setSubtitles = (track) => {
        if (track) player.toggleSubtitlesOn();
        player.setOption("captions", "track", track ? { languageCode: track.languageCode, vss_id: track.vssId } : {});
      };

      const subtitleSizes = [-1, 0, 1, 2, 3].map((size) => ({ name: `${100 + 50 * size}%`, value: size }));

      const audioTrackId = player.getAudioTrack()?.id;
      const audioTracks = player.getAvailableAudioTracks().map((track) => ({ name: String(track), value: track }));

      const speeds = player.getAvailablePlaybackRates().map((rate) => ({ name: `${rate}×`, value: rate }));

      const qualities = [
        ...player
          .getAvailableQualityData()
          .map(({ quality, qualityLabel }) => ({ name: qualityLabel, value: quality }))
          .reverse(),
        { name: "Auto", value: "auto" },
      ];

      const sleepTimes = [0, 10, 15, 20, 30, 45, 60].map((minutes) => ({
        name: minutes ? `${minutes} minutes` : "Off",
        value: minutes,
      }));

      const settings = [
        choice("Quality", qualities, (quality) => quality === player.getPreferredQuality(), (quality) =>
          player.setPlaybackQualityRange(quality, quality),
        ),
        choice("Speed", speeds, (rate) => rate === player.getPlaybackRate(), (rate) => player.setPlaybackRate(rate), "<  >"),
        choice("Subtitles", subtitles, (track) => track?.vssId === captionId, setSubtitles, "c"),
        choice(
          "Subtitle size",
          subtitleSizes,
          (size) => size === (player.getSubtitlesUserSettings()?.fontSizeIncrement ?? 0),
          (size) => player.updateSubtitlesUserSettings({ fontSizeIncrement: size }),
        ),
        {
          label: "Volume",
          value: player.isMuted() ? "Muted" : `${player.getVolume()}%`,
          change: (step) => {
            player.unMute();
            player.setVolume(player.getVolume() + 5 * step);
          },
        },
        toggle("Stable volume", Boolean(player.getDrcUserPreference()), (on) => player.setDrcUserPreference(Number(on))),
        toggle("Voice boost", Boolean(player.getVoiceBoostUserPreference()), (on) =>
          player.setVoiceBoostUserPreference(Number(on)),
        ),
        toggle("Annotations", annotations, (on) => {
          annotations = on;
          if (on) player.loadModule("annotations_module");
          else player.unloadModule("annotations_module");
        }),
        toggle("Loop", player.getLoopVideo(), (on) => player.setLoopVideo(on)),
        choice("Sleep timer", sleepTimes, (minutes) => minutes === sleepMinutes, setSleepTimer),
      ];

      if (audioTracks.length > 1) {
        const setAudioTrack = (track) => player.setAudioTrack(track);
        settings.splice(2, 0, choice("Audio track", audioTracks, (track) => track.id === audioTrackId, setAudioTrack));
      }

      return settings;
    };

    const readStatRows = () => {
      measure ??= tellyMeasure.create(player.querySelector("video"));
      const measured = measure.read();
      const statistics = player.getStatsForNerds();
      const [resolution, bestResolution] = statistics.resolution.split(" / ");
      const [videoCodec, audioCodec] = statistics.codecs.split(" / ");
      const audioLevel = (label, decibels) => {
        const silent = decibels < -60;

        return {
          label,
          value: silent ? "Silent" : `${decibels.toFixed(0)} dB`,
          level: silent ? 0 : 1 + decibels / 60,
        };
      };

      return [
        audioLevel("Average audio level", measured.averageAudioDecibels),
        audioLevel("Peak audio level", measured.peakAudioDecibels),
        { label: "Loudness", value: statistics.volume },
        { label: "Resolution", value: resolution },
        { label: "Best available", value: bestResolution },
        { label: "Real frame rate", value: `${measured.framesPerSecond.toFixed(1)} fps` },
        { label: "Dropped frames", value: `${measured.droppedFrames} of ${measured.totalFrames}` },
        { label: "Video bit rate", value: `${(measured.videoBitsPerSecond / 1e6).toFixed(2)} Mbps` },
        { label: "Audio bit rate", value: `${(measured.audioBitsPerSecond / 1e3).toFixed(0)} kbps` },
        { label: "Video codec", value: videoCodec },
        { label: "Audio codec", value: audioCodec },
        { label: "Color", value: statistics.color },
        { label: "Buffer", value: statistics.buffer_health_seconds },
        { label: "Connection", value: statistics.bandwidth_kbps },
      ];
    };

    const whenLoaded = (readRows) => () =>
      player?.getPlayerResponse() ? [{ rows: readRows() }] : [{ heading: "Loading", rows: [] }];

    const readSettings = whenLoaded(readSettingRows);
    const readStats = whenLoaded(readStatRows);

    return { element, play, leave, setDefaultQuality, readSettings, readStats, isOpen: () => !element.hidden };
  };

  return { create };
})();
