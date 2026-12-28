const tellyPopup = (() => {
  const node = (className, ...children) => {
    const element = document.createElement("div");
    element.className = className;
    element.append(...children);
    return element;
  };

  const create = () => {
    const sectionsElement = node("telly-sections");
    const hintsElement = node("telly-hints");
    const element = node("telly-popup", sectionsElement, hintsElement);
    element.hidden = true;

    let openName = "";
    let readSections = null;
    let hints = "";
    let layout = "";
    let rowElements = [];
    let selected = 0;
    let timer = null;
    let focusedBefore = null;

    const readRows = () => readSections().flatMap((section) => section.rows);
    const isSelectable = (row) => row.change || row.choose || row.actions;
    const readSelectable = () => readRows().filter(isSelectable);

    const render = () => {
      const sections = readSections();
      const rows = sections.flatMap((section) => section.rows);
      const selectable = rows.filter(isSelectable);
      const newLayout = JSON.stringify(sections, ["heading", "rows", "key", "icon", "label", "note", "current", "wrap", "time"]);

      if (newLayout !== layout) {
        layout = newLayout;
        rowElements = [];

        const current = selectable.findIndex((row) => row.current);
        if (current !== -1) selected = current;

        sectionsElement.replaceChildren(
          ...sections.map(({ heading, rows }) => {
            const elements = rows.map((row) => {
              const label = node("telly-label", row.label);
              const rowElement = node("telly-row", label, node("telly-value"));
              rowElement.classList.toggle("telly-current", Boolean(row.current));
              rowElement.classList.toggle("telly-wrap", Boolean(row.wrap));
              if (row.key) rowElement.dataset.key = row.key;
              if (row.time) label.prepend(node("telly-time", row.time));
              if (row.note) label.append(node("telly-note", row.note));
              if (row.input) label.append(row.input);

              if (row.icon) {
                const icon = document.createElement("img");
                icon.src = row.icon;
                icon.alt = "";
                label.prepend(icon);
              }

              return rowElement;
            });
            rowElements.push(...elements);
            return node("telly-section", ...(heading ? [node("telly-heading", heading)] : []), ...elements);
          }),
        );
      }

      selected = Math.max(0, Math.min(selected, selectable.length - 1));

      const overflows = sectionsElement.scrollHeight > sectionsElement.clientHeight;
      const workingHints = [
        { key: "↑  ↓", name: "Move", works: selectable.length > 1 },
        { key: "↑  ↓", name: "Scroll", works: selectable.length < 2 && overflows },
        { key: "←  →", name: "Change", works: selectable.some((row) => row.change) },
        { key: "Enter", name: "Choose", works: selectable.some((row) => row.choose) },
        { key: "Enter", name: "Save", works: rows.some((row) => row.input) },
        ...(selectable[selected]?.actions ?? []).map(({ key, name }) => ({ key, name, works: true })),
        { key: "esc", name: "Close", works: true },
      ].filter((hint) => hint.works);
      const newHints = JSON.stringify(workingHints);

      if (newHints !== hints) {
        hints = newHints;
        hintsElement.replaceChildren(
          ...workingHints.map(({ key, name }) => {
            const hint = node("telly-hint", name);
            hint.dataset.key = key;
            return hint;
          }),
        );
      }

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
      focusedBefore?.focus();
      focusedBefore = null;
    };

    const toggle = (name, newReadSections) => {
      const wasOpen = !element.hidden && openName === name;
      close();
      if (wasOpen) return;

      openName = name;
      layout = "";
      readSections = newReadSections;
      selected = 0;
      element.hidden = false;
      sectionsElement.scrollTop = 0;
      render();
      timer = setInterval(render, 100);

      const input = readRows().find((row) => row.input)?.input;
      if (!input) return;

      focusedBefore = document.activeElement;
      input.focus();
    };

    return {
      element,
      toggle,
      close,
      isOpen: () => !element.hidden,
      readActionKeys: () => {
        const actions = readSelectable()[selected]?.actions ?? [];
        return Object.fromEntries(actions.map(({ key, run }) => [key, run]));
      },
      move: (down) => {
        const view = sectionsElement.getBoundingClientRect();
        const selectedRow = sectionsElement.querySelector(".telly-selected");
        const { top } = (selectedRow ?? sectionsElement.firstChild).getBoundingClientRect();
        const { bottom } = (selectedRow ?? sectionsElement.lastChild).getBoundingClientRect();
        const offScreen = down > 0 ? bottom - view.bottom : view.top - top;

        if (offScreen > 1) {
          sectionsElement.scrollBy(0, down * Math.min(offScreen, view.height / 2));
          return;
        }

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
