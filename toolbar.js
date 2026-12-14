// Дополнительные кнопки разметки для редактора постов vas3k.club.
// Работает в контексте страницы (world: MAIN), чтобы достучаться до CodeMirror редактора.
(() => {
  const MARK = "vte-extra";

  // ---------- helpers ----------
  const lineRange = (cm) => {
    const from = cm.getCursor("from").line;
    let to = cm.getCursor("to").line;
    if (to > from && cm.getCursor("to").ch === 0) to -= 1; // выделение до начала следующей строки
    return [from, to];
  };

  const mapLines = (cm, fn) => {
    const [from, to] = lineRange(cm);
    cm.operation(() => {
      for (let i = from, n = 0; i <= to; i++, n++) {
        const text = cm.getLine(i);
        const next = fn(text, n);
        if (next !== text) cm.replaceRange(next, { line: i, ch: 0 }, { line: i, ch: text.length });
      }
    });
    cm.focus();
  };

  const wrap = (cm, before, after, placeholder) => {
    const sel = cm.getSelection();
    if (sel) {
      if (sel.startsWith(before) && sel.endsWith(after) && sel.length >= before.length + after.length) {
        cm.replaceSelection(sel.slice(before.length, sel.length - after.length), "around");
      } else {
        cm.replaceSelection(before + sel + after, "around");
      }
    } else {
      const cur = cm.getCursor();
      cm.replaceRange(before + placeholder + after, cur);
      cm.setSelection(
        { line: cur.line, ch: cur.ch + before.length },
        { line: cur.line, ch: cur.ch + before.length + placeholder.length }
      );
    }
    cm.focus();
  };

  // Вставляет блок отдельным абзацем: с пустой строкой до и после.
  const insertBlock = (cm, block, selectText) => {
    const cur = cm.getCursor("to");
    const line = cm.getLine(cur.line);
    const prevLine = cur.line > 0 ? cm.getLine(cur.line - 1) : "";
    const nextLine = cur.line + 1 < cm.lineCount() ? cm.getLine(cur.line + 1) : "";
    let from, to, prefix;
    if (line.trim()) {
      // курсор на строке с текстом: блок идёт после неё
      from = to = { line: cur.line, ch: line.length };
      prefix = "\n\n";
    } else {
      // пустая строка: блок встаёт на её место
      from = { line: cur.line, ch: 0 };
      to = { line: cur.line, ch: line.length };
      prefix = prevLine.trim() ? "\n" : "";
    }
    const suffix = line.trim() || nextLine.trim() ? "\n\n" : "\n";
    const start = cm.indexFromPos(from) + prefix.length;
    cm.replaceRange(prefix + block + suffix, from, to);
    if (selectText && block.includes(selectText)) {
      const i = start + block.indexOf(selectText);
      cm.setSelection(cm.posFromIndex(i), cm.posFromIndex(i + selectText.length));
    } else {
      cm.setCursor(cm.posFromIndex(start + block.length));
    }
    cm.focus();
  };

  // Любой маркер списка в начале строки: "- ", "* ", "1. ", "- [ ] ".
  const ANY_LIST_RE = /^\s*(?:[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+\.\s+)/;

  // Повторный клик снимает этот тип списка, иначе любой другой маркер меняется на новый.
  const prefixLines = (cm, makePrefix, ownRe) => {
    const [from, to] = lineRange(cm);
    let allOwn = true;
    for (let i = from; i <= to; i++) {
      const t = cm.getLine(i);
      if (t.trim() && !ownRe.test(t)) allOwn = false;
    }
    let n = 0;
    mapLines(cm, (t) => {
      if (!t.trim()) return t;
      const plain = t.replace(ANY_LIST_RE, "");
      return allOwn ? plain : makePrefix(n++) + plain;
    });
  };

  // ---------- buttons ----------
  const BUTTONS = [
    { sep: true },
    { icon: "fas fa-strikethrough", title: "Зачеркнуть (~~текст~~)", run: (cm) => wrap(cm, "~~", "~~", "текст") },
    {
      icon: "fas fa-list-ol",
      title: "Нумерованный список",
      run: (cm) => prefixLines(cm, (n) => `${n + 1}. `, /^\d+\.\s+/),
    },
    {
      icon: "far fa-check-square",
      title: "Кликер: пункты, на которые читатели могут нажать (- [ ] ...)",
      run: (cm) => prefixLines(cm, () => "- [ ] ", /^[-*]\s+\[[ xX]\]\s+/),
    },
    { icon: "fas fa-minus", title: "Разделитель (---)", run: (cm) => insertBlock(cm, "---") },
    {
      icon: "fas fa-table",
      title: "Таблица",
      run: (cm) =>
        insertBlock(
          cm,
          "| Колонка 1 | Колонка 2 | Колонка 3 |\n| --- | --- | --- |\n| текст | текст | текст |\n| текст | текст | текст |",
          "Колонка 1"
        ),
    },
  ];

  const makeButton = (cm, b) => {
    if (b.sep) {
      const i = document.createElement("i");
      i.className = "separator " + MARK;
      i.textContent = "|";
      return i;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = MARK;
    btn.title = b.title;
    btn.setAttribute("aria-label", b.title);
    btn.tabIndex = -1;
    btn.innerHTML = `<i class="${b.icon}"></i>`;
    btn.addEventListener("mousedown", (e) => e.preventDefault()); // не терять выделение
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      b.run(cm);
    });
    return btn;
  };

  const enhance = (container) => {
    if (container.dataset.vte) return;
    const toolbar = container.querySelector(".editor-toolbar");
    const cmEl = container.querySelector(".CodeMirror");
    const cm = cmEl && cmEl.CodeMirror;
    if (!toolbar || !cm) return;
    container.dataset.vte = "1";
    BUTTONS.forEach((b) => toolbar.appendChild(makeButton(cm, b)));

    cm.addKeyMap({
      "Shift-Cmd-X": () => wrap(cm, "~~", "~~", "текст"),
      "Shift-Ctrl-X": () => wrap(cm, "~~", "~~", "текст"),
    });
  };

  const scan = () => document.querySelectorAll(".compose-form .EasyMDEContainer").forEach(enhance);
  scan();
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
})();
