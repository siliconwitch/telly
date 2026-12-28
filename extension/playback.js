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
    let measure = null;
    let annotations = true;
    let sleepMinutes = 0;
    let sleepTimer = null;

    const playCurrent = () => {
      player.loadVideoById(list.videos[index].id);
      measure?.restartAudioLevels();
      // YouTube forgets the quality each time a video loads.
      player.setPlaybackQualityRange(defaultQuality, defaultQuality);
      player.focus();
    };

    const playNext = async () => {
      if (index + 1 === list.videos.length) await list.more(1);
      if (element.hidden || index + 1 === list.videos.length) return;

      index += 1;
      playCurrent();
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
      }

      if (!element.hidden) playCurrent();
    };

    const setDefaultQuality = (name) => {
      defaultQuality = playerQualities[name];
    };

    const leave = () => {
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
