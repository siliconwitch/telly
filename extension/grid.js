const tellyGrid = (() => {
  let columns = 4;
  let rows = 3;

  const setSize = (newColumns, newRows) => {
    columns = newColumns;
    rows = newRows;
  };

  const node = (className, ...children) => {
    const element = document.createElement("div");
    element.className = className;
    element.append(...children);
    return element;
  };

  const createCard = (video) => {
    const image = document.createElement("img");
    image.src = video.thumbnail;
    image.alt = "";

    const thumbnail = node("telly-thumbnail", image);
    if (video.duration) thumbnail.append(node("telly-duration", video.duration));
    if (video.source) thumbnail.append(node(`telly-source telly-${video.source.toLowerCase()}`, video.interest ?? video.source));

    if (video.playedPercent) {
      const played = node("telly-played");
      played.style.width = `${video.playedPercent}%`;
      thumbnail.append(played);
    }

    const details = node(
      "telly-details",
      node("telly-channel", video.channel),
      node("telly-facts", video.details.map((detail) => ` · ${detail}`).join("")),
    );

    return node("telly-card", thumbnail, node("telly-title", video.title), details);
  };

  const create = (list) => {
    const element = node("telly-grid");
    const cards = [];
    let focused = 0;
    let filling = false;

    const showNewVideos = () => {
      const added = list.videos.slice(cards.length).map(createCard);
      cards.push(...added);
      element.append(...added);
    };

    const focus = (index) => {
      showNewVideos();
      if (!cards.length) return;

      cards[focused].classList.remove("telly-focused");
      focused = Math.max(0, Math.min(index, cards.length - 1));
      cards[focused].classList.add("telly-focused");
      cards[focused].scrollIntoView({ block: "nearest" });
      if (focused === cards.length - 1) element.scrollTop = element.scrollHeight; // the progress shows below the last video
    };

    const fill = async () => {
      if (filling) return;
      filling = true;
      if (!cards.length) element.replaceChildren();

      while (element.scrollHeight - element.scrollTop < 4 * element.clientHeight) {
        element.dataset.progress = "calling YouTube";
        const added = await list.more(columns * rows);
        delete element.dataset.progress;

        if (!added.length) {
          if (!cards.length) element.replaceChildren(node("telly-message", "No videos"));
          break;
        }

        if (cards.length) showNewVideos();
        else focus(0);
      }

      filling = false;
    };

    list.onProgress((steps) => {
      if ("progress" in element.dataset) element.dataset.progress = steps.join(", ") || "calling YouTube";
    });

    element.addEventListener("scroll", fill);
    new ResizeObserver(fill).observe(element);

    return {
      element,
      list,
      fill,
      focus,
      focusedIndex: () => focused,
      move: (right, down) => focus(focused + right + down * columns),
    };
  };

  return { create, setSize };
})();
