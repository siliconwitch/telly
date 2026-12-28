const tellyMeasure = (() => {
  // Measures the video while something keeps calling read().
  const create = (video) => {
    const audio = new AudioContext();
    const analyser = audio.createAnalyser();
    analyser.fftSize = 8192; // 170 ms, longer than the 100 ms between reads
    const waveform = new Float32Array(analyser.fftSize);
    const stream = video.captureStream();
    let connectedTrack = null;
    let source = null;
    let samples = [];
    let audioPowerSum = 0;
    let audioPowerCount = 0;
    let audioPeak = 0;

    const restartAudioLevels = () => {
      audioPowerSum = 0;
      audioPowerCount = 0;
      audioPeak = 0;
    };

    const readAudioLevels = () => {
      stream.getVideoTracks().forEach((track) => track.stop());

      // Tracks of earlier videos stay in the stream and still report themselves as live.
      const track = stream.getAudioTracks().at(-1);

      if (track !== connectedTrack) {
        source?.disconnect();
        source = track ? audio.createMediaStreamSource(new MediaStream([track])) : null;
        source?.connect(analyser);
        connectedTrack = track;
      }

      analyser.getFloatTimeDomainData(waveform);
      const power = waveform.reduce((sum, value) => sum + value * value, 0) / waveform.length;

      // Loudness meters also leave out everything under -70 dB, such as pauses.
      if (power > 1e-7) {
        audioPowerSum += power;
        audioPowerCount += 1;
      }

      audioPeak = waveform.reduce((highest, value) => Math.max(highest, Math.abs(value)), audioPeak);

      return {
        averageAudioDecibels: audioPowerCount ? 10 * Math.log10(audioPowerSum / audioPowerCount) : -Infinity,
        peakAudioDecibels: 20 * Math.log10(audioPeak),
      };
    };

    const read = () => {
      const { totalVideoFrames, droppedVideoFrames } = video.getVideoPlaybackQuality();
      const sample = {
        time: performance.now(),
        shownFrames: totalVideoFrames - droppedVideoFrames,
        videoBytes: video.webkitVideoDecodedByteCount,
        audioBytes: video.webkitAudioDecodedByteCount,
      };

      // The counters restart when a new video loads.
      if (samples.length && sample.videoBytes < samples.at(-1).videoBytes) samples = [];
      samples = [...samples.filter(({ time }) => sample.time - time < 3000), sample];

      const seconds = (sample.time - samples[0].time) / 1000;
      const perSecond = (key) => (seconds ? (sample[key] - samples[0][key]) / seconds : 0);

      return {
        framesPerSecond: perSecond("shownFrames"),
        videoBitsPerSecond: 8 * perSecond("videoBytes"),
        audioBitsPerSecond: 8 * perSecond("audioBytes"),
        droppedFrames: droppedVideoFrames,
        totalFrames: totalVideoFrames,
        ...readAudioLevels(),
      };
    };

    return { read, restartAudioLevels };
  };

  return { create };
})();
