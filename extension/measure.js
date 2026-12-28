const tellyMeasure = (() => {
  // Measures the video while something keeps calling read().
  const create = (video) => {
    const audio = new AudioContext();
    const analyser = audio.createAnalyser();
    const waveform = new Float32Array(analyser.fftSize);
    const stream = video.captureStream();
    let connectedTrack = null;
    let source = null;
    let samples = [];

    const readAudioLevel = () => {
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
      const peak = waveform.reduce((highest, value) => Math.max(highest, Math.abs(value)), 0);
      return 20 * Math.log10(peak);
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
        audioDecibels: readAudioLevel(),
      };
    };

    return { read };
  };

  return { create };
})();
