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
    let earlier = [];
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
      if (element.hidden || isAd || hasEnded || player.getVideoData().video_id !== current?.id) return;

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
        const { id, title } = current;
        tellyErrors.clear("Transcript");

        tellyYouTube.transcript(player, id).then(
          (text) => {
            if (current?.id === id) transcript = text;
          },
          (error) => {
            if (current?.id !== id || element.hidden) return; // the player drops the captions of a video that the user left
            tellyErrors.add("Transcript", `telly can't read the transcript of "${title}": ${error.message}`);
          },
        );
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
      delete element.dataset.progress;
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
      if (!current) return;

      const finished = current;
      element.dataset.progress = "finding the next video";

      const next = (await upcoming) ?? (await list.next(finished));
      if (element.hidden || current !== finished) return;

      delete element.dataset.progress;
      if (!next) return;

      recordPlay();
      earlier.push(finished);
      playVideo(next);
    };

    const playPrevious = () => {
      if (!earlier.length) return;

      recordPlay();
      playVideo(earlier.pop());
    };

    const play = async (newList, newIndex) => {
      list = newList;
      index = newIndex;
      current = null;
      earlier = [];
      element.dataset.progress = "calling YouTube";
      element.hidden = false;

      if (!player) {
        player = await tellyYouTube.findPlayer();
        element.append(player);
        player.addEventListener("onStateChange", (state) => {
          if (state === 0 && !element.hidden) playNext();
        });
        player.querySelector("video").addEventListener("timeupdate", trackPlay);
      }

      if (!list.videos.length) await list.more(1);
      if (element.hidden || list !== newList) return;

      if (list.videos.length) playVideo(list.videos[index]);
      else leave();
    };

    const setDefaultQuality = (name) => {
      defaultQuality = playerQualities[name];
    };

    const leave = () => {
      recordPlay();
      element.hidden = true;
      player?.stopVideo();
      return { list, index, video: current ?? list.videos[index] };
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

    const choice = (options, isCurrent, set, key) => {
      const current = options.findIndex((option) => isCurrent(option.value));

      return {
        key,
        value: options[current]?.name ?? "",
        change: (step) => {
          const next = Math.max(0, Math.min(current + step, options.length - 1));
          if (next !== current) set(options[next].value);
        },
      };
    };

    const toggle = (isOn, set) => {
      const options = [
        { name: "Off", value: false },
        { name: "On", value: true },
      ];

      return choice(options, (value) => value === isOn, set);
    };

    const settingReaders = {
      Quality: () => {
        const qualities = [
          ...player
            .getAvailableQualityData()
            .map(({ quality, qualityLabel }) => ({ name: qualityLabel, value: quality }))
            .reverse(),
          { name: "Auto", value: "auto" },
        ];
        const setQuality = (quality) => player.setPlaybackQualityRange(quality, quality);

        return choice(qualities, (quality) => quality === player.getPreferredQuality(), setQuality);
      },
      Speed: () => {
        const speeds = player.getAvailablePlaybackRates().map((rate) => ({ name: `${rate}×`, value: rate }));

        return choice(speeds, (rate) => rate === player.getPlaybackRate(), (rate) => player.setPlaybackRate(rate), "<  >");
      },
      "Audio track": () => {
        const audioTracks = player.getAvailableAudioTracks().map((track) => ({ name: String(track), value: track }));
        if (audioTracks.length < 2) return null;

        const audioTrackId = player.getAudioTrack()?.id;
        return choice(audioTracks, (track) => track.id === audioTrackId, (track) => player.setAudioTrack(track));
      },
      Subtitles: () => {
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

        return choice(subtitles, (track) => track?.vssId === captionId, setSubtitles);
      },
      "Subtitle size": () =>
        choice(
          [-1, 0, 1, 2, 3].map((size) => ({ name: `${100 + 50 * size}%`, value: size })),
          (size) => size === (player.getSubtitlesUserSettings()?.fontSizeIncrement ?? 0),
          (size) => player.updateSubtitlesUserSettings({ fontSizeIncrement: size }),
        ),
      Volume: () => ({
        value: player.isMuted() ? "Muted" : `${player.getVolume()}%`,
        change: (step) => {
          player.unMute();
          player.setVolume(player.getVolume() + 5 * step);
        },
      }),
      "Stable volume": () =>
        toggle(Boolean(player.getDrcUserPreference()), (on) => player.setDrcUserPreference(Number(on))),
      "Voice boost": () =>
        toggle(Boolean(player.getVoiceBoostUserPreference()), (on) => player.setVoiceBoostUserPreference(Number(on))),
      Annotations: () =>
        toggle(annotations, (on) => {
          annotations = on;
          if (on) player.loadModule("annotations_module");
          else player.unloadModule("annotations_module");
        }),
      Loop: () => toggle(player.getLoopVideo(), (on) => player.setLoopVideo(on)),
      "Sleep timer": () => {
        const sleepTimes = [0, 10, 15, 20, 30, 45, 60].map((minutes) => ({
          name: minutes ? `${minutes} minutes` : "Off",
          value: minutes,
        }));

        return choice(sleepTimes, (minutes) => minutes === sleepMinutes, setSleepTimer);
      },
    };

    const createStatReaders = () => {
      measure ??= tellyMeasure.create(player.querySelector("video"));
      const measured = measure.read();
      const statistics = player.getStatsForNerds?.(); // each row that needs a missing answer fails by itself
      const audioLevel = (decibels) => {
        const silent = decibels < -60;

        return {
          value: silent ? "Silent" : `${decibels.toFixed(0)} dB`,
          level: silent ? 0 : 1 + decibels / 60,
        };
      };

      return {
        "Average audio level": () => audioLevel(measured.averageAudioDecibels),
        "Peak audio level": () => audioLevel(measured.peakAudioDecibels),
        Loudness: () => ({ value: statistics.volume }),
        Resolution: () => ({ value: statistics.resolution.split(" / ")[0] }),
        "Best available": () => ({ value: statistics.resolution.split(" / ")[1] }),
        "Real frame rate": () => ({ value: `${measured.framesPerSecond.toFixed(1)} fps` }),
        "Dropped frames": () => ({ value: `${measured.droppedFrames} of ${measured.totalFrames}` }),
        "Video bit rate": () => ({ value: `${(measured.videoBitsPerSecond / 1e6).toFixed(2)} Mbps` }),
        "Audio bit rate": () => ({ value: `${(measured.audioBitsPerSecond / 1e3).toFixed(0)} kbps` }),
        "Video codec": () => ({ value: statistics.codecs.split(" / ")[0] }),
        "Audio codec": () => ({ value: statistics.codecs.split(" / ")[1] }),
        Color: () => ({ value: statistics.color }),
        Buffer: () => ({ value: statistics.buffer_health_seconds }),
        Connection: () => ({ value: statistics.bandwidth_kbps }),
      };
    };

    const readRows = (readers) =>
      Object.entries(readers).flatMap(([label, read]) => {
        const errorSource = `Player ${label}`;
        tellyErrors.clear(errorSource);

        try {
          const row = read();
          return row ? [{ label, ...row }] : [];
        } catch (error) {
          tellyErrors.add(errorSource, `${label} is missing from the player's popup: ${error.message}`);
          return [];
        }
      });

    const whenLoaded = (createReaders) => () =>
      player?.getPlayerResponse() ? [{ rows: readRows(createReaders()) }] : [{ heading: "Loading: waiting for the player", rows: [] }];

    const readSettings = whenLoaded(() => settingReaders);
    const readStats = whenLoaded(createStatReaders);

    return {
      element,
      play,
      playNext,
      playPrevious,
      leave,
      pause: () => player?.pauseVideo(),
      readList: () => list,
      setDefaultQuality,
      readSettings,
      readStats,
      isOpen: () => !element.hidden,
    };
  };

  return { create };
})();
