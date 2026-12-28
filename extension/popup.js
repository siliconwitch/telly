const tellyPopup = (() => {
  const node = (className, ...children) => {
    const element = document.createElement("div");
    element.className = className;
    element.append(...children);
    return element;
  };

  const create = () => {
    const titleElement = node("telly-popup-title");
    const sectionsElement = node("telly-sections");
    const element = node("telly-popup", titleElement, sectionsElement);
    element.hidden = true;

    let readSections = null;
    let layout = "";
    let rowElements = [];
    let selected = 0;
    let timer = null;

    const readRows = () => readSections().flatMap((section) => section.rows);
    const readSelectable = () => readRows().filter((row) => row.change || row.choose);

    const render = () => {
      const sections = readSections();
      const newLayout = JSON.stringify(sections.map(({ heading, rows }) => [heading, rows.map((row) => row.label)]));

      if (newLayout !== layout) {
        layout = newLayout;
        rowElements = [];
        sectionsElement.replaceChildren(
          ...sections.map(({ heading, rows }) => {
            const elements = rows.map((row) => node("telly-row", node("telly-label", row.label), node("telly-value")));
            rowElements.push(...elements);
            return node("telly-section", node("telly-heading", heading), ...elements);
          }),
        );
      }

      const rows = sections.flatMap((section) => section.rows);
      const selectable = rows.filter((row) => row.change || row.choose);
      selected = Math.max(0, Math.min(selected, selectable.length - 1));

      rows.forEach((row, index) => {
        const rowElement = rowElements[index];
        const value = rowElement.lastChild;
        if (value.textContent !== (row.value ?? "")) value.textContent = row.value ?? "";
        value.classList.toggle("telly-level", row.level !== undefined);
        value.style.setProperty("--level", row.level ?? 0);

        const isSelected = row === selectable[selected];
        if (isSelected && !rowElement.classList.contains("telly-selected")) rowElement.scrollIntoView({ block: "nearest" });
        rowElement.classList.toggle("telly-selected", isSelected);
        rowElement.classList.toggle("telly-adjustable", isSelected && Boolean(row.change));
      });
    };

    const close = () => {
      clearInterval(timer);
      element.hidden = true;
    };

    const toggle = (title, newReadSections) => {
      const wasOpen = !element.hidden && titleElement.textContent === title;
      close();
      if (wasOpen) return;

      titleElement.textContent = title;
      readSections = newReadSections;
      selected = 0;
      element.hidden = false;
      render();
      timer = setInterval(render, 100);
    };

    return {
      element,
      toggle,
      close,
      isOpen: () => !element.hidden,
      move: (down) => {
        selected += down;
        render();
      },
      change: (step) => {
        readSelectable()[selected]?.change?.(step);
        render();
      },
      choose: () => readSelectable()[selected]?.choose?.(),
    };
  };

  return { create };
})();
