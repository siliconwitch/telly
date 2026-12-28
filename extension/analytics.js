const tellyAnalytics = (() => {
  const node = (className, ...children) => {
    const element = document.createElement("div");
    element.className = className;
    element.append(...children);
    return element;
  };

  const periods = {
    month: ({ time }) => new Date(time).toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
    quarter: ({ time }) => `Q${Math.floor(new Date(time).getMonth() / 3) + 1} ${new Date(time).getFullYear()}`,
    year: ({ time }) => String(new Date(time).getFullYear()),
  };

  const sumSeconds = (plays, readGroup) =>
    [...Map.groupBy(plays, readGroup)].map(([label, group]) => ({
      label,
      seconds: group.reduce((sum, { playedSeconds }) => sum + playedSeconds, 0),
    }));

  const createTimes = (heading, totals) => {
    const rows = totals.map(({ label, seconds }) => {
      const time = `${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min`;
      return node("telly-row", node("telly-label", label), node("telly-value", time));
    });

    return node("telly-section", node("telly-heading", heading), ...rows);
  };

  const createPlay = ({ time, title, channel, verdict }) => {
    // Sweden writes dates as 2026-01-31 18:05.
    const localTime = new Date(time).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" });
    const lines = [
      verdict?.held && `Held interest: ${verdict.held}`,
      verdict?.lost && `Lost interest: ${verdict.lost}`,
    ].filter(Boolean);

    return node(
      "telly-row telly-wrap",
      node("telly-label", node("telly-time", localTime), `${title} · ${channel}`),
      ...(lines.length ? lines : ["No verdict"]).map((line) => node("telly-label telly-note", line)),
    );
  };

  const open = () => {
    const element = node("telly-analytics");
    element.dataset.progress = "reading the play records";

    const show = ({ detail }) => {
      delete element.dataset.progress;

      const plays = detail.toReversed();
      if (!plays.length) {
        element.append(node("telly-message", "Nothing played yet"));
        return;
      }

      const kinds = [
        { name: "Videos", kindPlays: plays.filter(({ isMusic }) => !isMusic) },
        { name: "Music", kindPlays: plays.filter(({ isMusic }) => isMusic) },
      ];

      for (const { name, kindPlays } of kinds) {
        const creators = sumSeconds(kindPlays, ({ channel }) => channel)
          .toSorted((first, second) => second.seconds - first.seconds)
          .slice(0, 10);

        element.append(
          ...Object.entries(periods).map(([period, readPeriod]) =>
            createTimes(`${name} by ${period}`, sumSeconds(kindPlays, readPeriod)),
          ),
          createTimes(`${name}: top creators`, creators),
        );
      }

      element.append(node("telly-section telly-verdicts", node("telly-heading", "Verdicts"), ...plays.map(createPlay)));
    };

    document.addEventListener("telly-plays", show, { once: true });
    document.dispatchEvent(new CustomEvent("telly-read-plays"));

    return {
      element,
      scroll: (down) => element.scrollBy(0, (down * element.clientHeight) / 2),
    };
  };

  return { open };
})();
