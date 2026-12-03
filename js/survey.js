/* Interactive unit chart for the Programming Frequency Survey.
   Every dot is one respondent; switching questions animates the dots
   between answer columns so readers can follow individual students. */
(function () {
  "use strict";

  // One row per survey response (ProgrammingFrequencySurvey.csv, in file order).
  // null = question left blank by the respondent.
  var RESPONSES = [
    { id: 1,  year: 4, first: null,                last: "Majority manually", quality: "Increased",             output: "Somewhat less" },
    { id: 2,  year: 1, first: null,                last: "All manually",      quality: null,                    output: null },
    { id: 3,  year: 4, first: "All manually",      last: "Majority manually", quality: "Increased",             output: "Somewhat more" },
    { id: 4,  year: 2, first: "Majority manually", last: "Majority manually", quality: "Increased",             output: "Somewhat more" },
    { id: 5,  year: 4, first: "Majority manually", last: "Majority using AI", quality: "Stayed about the same", output: "Somewhat less" },
    { id: 6,  year: 4, first: "Majority manually", last: "Majority using AI", quality: "Increased",             output: "Somewhat more" },
    { id: 7,  year: 4, first: "All manually",      last: "Majority manually", quality: "Increased",             output: "Somewhat more" },
    { id: 8,  year: 3, first: "Majority manually", last: "Majority using AI", quality: "Stayed about the same", output: "Somewhat more" },
    { id: 9,  year: 3, first: "All manually",      last: "All manually",      quality: "Decreased",             output: "Much more" },
    { id: 10, year: 1, first: null,                last: "Majority using AI", quality: null,                    output: null },
    { id: 11, year: 2, first: "All manually",      last: "Majority manually", quality: "Increased",             output: "Much more" }
  ];

  var YEARS = [
    { n: 1, name: "First year",  adj: "First-year",  color: "var(--yr1)", on: "#0b0b0b" },
    { n: 2, name: "Second year", adj: "Second-year", color: "var(--yr2)", on: "#ffffff" },
    { n: 3, name: "Third year",  adj: "Third-year",  color: "var(--yr3)", on: "#ffffff" },
    { n: 4, name: "Fourth year", adj: "Fourth-year", color: "var(--yr4)", on: "#ffffff" }
  ];

  var MISSING = "__missing__";
  var MANUAL_SCALE = ["All manually", "Majority manually", "Majority using AI"];

  var VIEWS = {
    first: {
      field: "first",
      short: "First year of college",
      question: "In your first year of college, how much code did you write manually as opposed to using LLMs or agentic coding models (e.g. Claude Code, Copilot)?",
      cats: MANUAL_SCALE
    },
    last: {
      field: "last",
      short: "Past year",
      question: "In the last year, how much code did you write manually as opposed to using LLMs or agentic coding models (e.g. Claude Code, Copilot)?",
      cats: MANUAL_SCALE
    },
    quality: {
      field: "quality",
      short: "Code quality",
      question: "I feel as though the quality of my code has ____ since my first year of college.",
      cats: ["Decreased", "Stayed about the same", "Increased"]
    },
    output: {
      field: "output",
      short: "Code output",
      question: "Not counting class workload, do you feel as though you produce more or less code since your first year of college (by hand or with AI assistance)?",
      cats: ["Somewhat less", "Somewhat more", "Much more"]
    }
  };
  var VIEW_ORDER = ["first", "last", "quality", "output"];

  // ---------- Derived numbers for the headline insight of each view ----------
  function answered(field) { return RESPONSES.filter(function (r) { return r[field] !== null; }); }
  function count(rows, field, values) {
    return rows.filter(function (r) { return values.indexOf(r[field]) !== -1; }).length;
  }

  function insightFor(key) {
    var rows, k, n;
    if (key === "first") {
      rows = answered("first");
      k = count(rows, "first", ["Majority using AI"]);
      return {
        num: k + " of " + rows.length,
        text: "students who answered wrote most of their code with AI in their first year of college."
      };
    }
    if (key === "last") {
      var paired = RESPONSES.filter(function (r) { return r.first !== null && r.last !== null; });
      var toward = paired.filter(function (r) { return MANUAL_SCALE.indexOf(r.last) > MANUAL_SCALE.indexOf(r.first); }).length;
      var away = paired.filter(function (r) { return MANUAL_SCALE.indexOf(r.last) < MANUAL_SCALE.indexOf(r.first); }).length;
      rows = answered("last");
      k = count(rows, "last", ["Majority using AI"]);
      return {
        num: toward + " of " + paired.length,
        text: "students who answered both coding questions moved toward AI since their first year" +
          (away === 0 ? ", and none moved away. " : "; " + away + " moved away. ") +
          "In the past year, " + k + " of " + rows.length + " wrote most of their code with AI."
      };
    }
    if (key === "quality") {
      rows = answered("quality");
      k = count(rows, "quality", ["Increased"]);
      return { num: k + " of " + rows.length, text: "students who answered say the quality of their code has increased since their first year." };
    }
    rows = answered("output");
    k = count(rows, "output", ["Somewhat more", "Much more"]);
    n = rows.length;
    return { num: k + " of " + n, text: "students who answered say they produce more code than in their first year, not counting class workload." };
  }

  // ---------- DOM ----------
  var chart = document.getElementById("unit-chart");
  if (!chart) return;
  var plot = document.getElementById("unit-plot");
  var labelsEl = document.getElementById("unit-labels");
  var tip = document.getElementById("viz-tip");
  var legendEl = document.getElementById("viz-legend");
  var questionEl = document.getElementById("viz-question");
  var insightNum = document.getElementById("viz-insight-num");
  var insightText = document.getElementById("viz-insight-text");
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".viz-tab"));
  var replayBtn = document.getElementById("viz-replay");
  var tableBody = document.getElementById("viz-table-body");

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var state = { view: "first", highlight: null, active: null, interacted: false };
  var NCOLS = 4; // three answers + "No answer", identical across views
  var timers = [];

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }
  function yearOf(r) { return YEARS[r.year - 1]; }
  function display(v) { return v === null ? "No answer" : v; }

  // Column bands and count labels
  var bands = [], counts = [];
  for (var c = 0; c < NCOLS; c++) {
    var band = el("div", "unit-col-band");
    plot.appendChild(band);
    bands.push(band);
    var cnt = el("div", "unit-count", "0");
    plot.appendChild(cnt);
    counts.push(cnt);
  }

  // Dots
  var dots = RESPONSES.map(function (r) {
    var y = yearOf(r);
    var b = el("button", "dot");
    b.type = "button";
    b.dataset.year = String(r.year);
    b.style.setProperty("--c", y.color);
    b.style.setProperty("--on-c", y.on);
    var face = el("span", "dot-face", String(r.year));
    face.setAttribute("aria-hidden", "true");
    b.appendChild(face);
    b._r = r;
    plot.appendChild(b);
    return b;
  });

  // Legend chips (click to highlight a class year)
  YEARS.forEach(function (y) {
    var chip = el("button", "viz-chip");
    chip.type = "button";
    chip.setAttribute("aria-pressed", "false");
    chip.dataset.year = String(y.n);
    var sw = el("span", "viz-chip-swatch", String(y.n));
    sw.style.setProperty("--c", y.color);
    sw.style.setProperty("--on-c", y.on);
    sw.setAttribute("aria-hidden", "true");
    chip.appendChild(sw);
    chip.appendChild(document.createTextNode(y.name));
    var nYear = RESPONSES.filter(function (r) { return r.year === y.n; }).length;
    chip.setAttribute("aria-label", "Highlight " + y.name.toLowerCase() + " students (" + nYear + ")");
    chip.title = nYear + (nYear === 1 ? " student" : " students");
    chip.addEventListener("click", function () {
      state.interacted = true;
      setHighlight(state.highlight === y.n ? null : y.n);
    });
    legendEl.appendChild(chip);
  });

  function setHighlight(n) {
    state.highlight = n;
    if (n === null) chart.removeAttribute("data-hl");
    else chart.setAttribute("data-hl", String(n));
    legendEl.classList.toggle("has-active", n !== null);
    Array.prototype.forEach.call(legendEl.children, function (chip) {
      chip.setAttribute("aria-pressed", String(Number(chip.dataset.year) === n));
    });
  }

  // Table view
  RESPONSES.forEach(function (r) {
    var tr = el("tr");
    [String(r.id), yearOf(r).name, r.first, r.last, r.quality, r.output].forEach(function (v, i) {
      var td = el("td", i > 1 && v === null ? "is-missing" : "", i > 1 ? display(v) : v);
      tr.appendChild(td);
    });
    tableBody.appendChild(tr);
  });

  // ---------- Layout ----------
  function colIndex(view, r) {
    var v = r[VIEWS[view].field];
    if (v === null) return NCOLS - 1;
    return VIEWS[view].cats.indexOf(v);
  }

  function metrics() {
    var w = plot.clientWidth;
    var colW = w / NCOLS;
    var d = w < 420 ? 26 : (w >= 700 ? 34 : 30);
    var gap = w < 420 ? 6 : 8;
    var perRow = Math.max(1, Math.min(3, Math.floor((colW - 8 + gap) / (d + gap))));
    // Tallest stack across every view, so the plot height never jumps.
    var maxN = 0;
    VIEW_ORDER.forEach(function (key) {
      var tally = [0, 0, 0, 0];
      RESPONSES.forEach(function (r) { tally[colIndex(key, r)]++; });
      maxN = Math.max.apply(null, [maxN].concat(tally));
    });
    var rows = Math.ceil(maxN / perRow);
    var top = 34; // room for the count label
    var h = top + rows * (d + gap) + gap;
    return { w: w, colW: colW, d: d, gap: gap, perRow: perRow, h: h };
  }

  function layout() {
    var m = metrics();
    var view = VIEWS[state.view];
    plot.style.height = m.h + "px";
    chart.style.setProperty("--d", m.d + "px");

    // Group respondents into columns; seniors at the bottom so class years cluster.
    var cols = [[], [], [], []];
    RESPONSES.forEach(function (r, i) { cols[colIndex(state.view, r)].push(i); });
    cols.forEach(function (list) {
      list.sort(function (a, b) {
        return (RESPONSES[b].year - RESPONSES[a].year) || (RESPONSES[a].id - RESPONSES[b].id);
      });
    });

    var order = 0;
    cols.forEach(function (list, ci) {
      var cx = (ci + 0.5) * m.colW;
      var rowsUsed = Math.ceil(list.length / m.perRow);
      list.forEach(function (idx, k) {
        var row = Math.floor(k / m.perRow);
        var inRow = Math.min(m.perRow, list.length - row * m.perRow);
        var pos = k % m.perRow;
        var rowW = inRow * m.d + (inRow - 1) * m.gap;
        var x = cx - rowW / 2 + pos * (m.d + m.gap);
        var y = m.h - m.gap - (row + 1) * m.d - row * m.gap;
        var dot = dots[idx];
        dot.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)";
        dot.style.transitionDelay = reduceMotion ? "0ms" : (order * 28) + "ms";
        dot.classList.toggle("is-missing", ci === NCOLS - 1);
        order++;
      });

      // Band + count label
      var bw = Math.min(m.colW - 8, m.perRow * (m.d + m.gap) + 18);
      bands[ci].style.left = (cx - bw / 2) + "px";
      bands[ci].style.width = bw + "px";
      bands[ci].classList.toggle("is-missing", ci === NCOLS - 1);
      var stackTop = m.h - m.gap - rowsUsed * (m.d + m.gap);
      var labelY = (list.length ? stackTop : m.h - m.gap) - 24;
      counts[ci].textContent = String(list.length);
      counts[ci].classList.toggle("is-zero", list.length === 0);
      counts[ci].style.transform = "translate(" + cx.toFixed(1) + "px," + labelY.toFixed(1) + "px)";
    });

    // Accessible names reflect the current question
    dots.forEach(function (dot) {
      var r = dot._r;
      var v = display(r[view.field]);
      dot.setAttribute("aria-label", "Student " + r.id + ", " + yearOf(r).name.toLowerCase() + ": " + view.short + " — " + v);
    });
  }

  function renderLabels() {
    var view = VIEWS[state.view];
    labelsEl.style.setProperty("--cols", NCOLS);
    labelsEl.textContent = "";
    view.cats.concat([MISSING]).forEach(function (cat) {
      var lab = el("div", "unit-label" + (cat === MISSING ? " is-missing" : ""), cat === MISSING ? "No answer" : cat);
      labelsEl.appendChild(lab);
    });
  }

  function renderText() {
    var view = VIEWS[state.view];
    questionEl.textContent = view.question;
    var ins = insightFor(state.view);
    insightNum.textContent = ins.num;
    insightText.textContent = ins.text;
  }

  function setView(key, opts) {
    opts = opts || {};
    if (!VIEWS[key]) return;
    state.view = key;
    tabs.forEach(function (t) {
      var on = t.dataset.view === key;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
    });
    hideTip();
    renderLabels();
    renderText();
    layout();
  }

  function clearTimers() { timers.forEach(clearTimeout); timers = []; }

  function playShift() {
    clearTimers();
    setView("first");
    timers.push(setTimeout(function () { setView("last"); }, reduceMotion ? 0 : 1300));
  }

  // ---------- Tooltip ----------
  function showTip(dot) {
    var r = dot._r, y = yearOf(r);
    dots.forEach(function (d) { d.classList.toggle("is-active", d === dot); });
    state.active = dot;
    tip.textContent = "";
    var head = el("div", "viz-tip-head");
    var key = el("span", "viz-tip-key");
    key.style.setProperty("--c", y.color);
    head.appendChild(key);
    head.appendChild(document.createTextNode(y.adj + " student"));
    tip.appendChild(head);
    var dl = el("dl");
    VIEW_ORDER.forEach(function (k) {
      var row = el("div", "viz-tip-row" + (k === state.view ? " is-current" : ""));
      row.appendChild(el("dt", null, VIEWS[k].short));
      row.appendChild(el("dd", null, display(r[VIEWS[k].field])));
      dl.appendChild(row);
    });
    tip.appendChild(dl);
    tip.hidden = false;

    // Position above the dot, clamped to the chart
    var cRect = chart.getBoundingClientRect();
    var dRect = dot.getBoundingClientRect();
    var tw = tip.offsetWidth, th = tip.offsetHeight;
    var x = dRect.left - cRect.left + dRect.width / 2 - tw / 2;
    x = Math.max(0, Math.min(x, cRect.width - tw));
    // Always above the dot so the answer labels stay readable; the figure has room above.
    var yPos = dRect.top - cRect.top - th - 10;
    tip.style.transform = "translate(" + x.toFixed(0) + "px," + yPos.toFixed(0) + "px)";
  }
  function hideTip() {
    tip.hidden = true;
    state.active = null;
    dots.forEach(function (d) { d.classList.remove("is-active"); });
  }

  dots.forEach(function (dot) {
    dot.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") showTip(dot); });
    dot.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") hideTip(); });
    dot.addEventListener("focus", function () { showTip(dot); });
    dot.addEventListener("blur", hideTip);
    // Touch: remember whether this dot was already open before the tap focused it,
    // so a second tap closes the tooltip and a first tap opens it.
    dot.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse") dot._wasActive = state.active === dot;
    });
    dot.addEventListener("click", function (e) {
      e.stopPropagation();
      state.interacted = true;
      if (dot._wasActive) hideTip(); else showTip(dot);
      dot._wasActive = false;
    });
  });
  document.addEventListener("click", function (e) {
    if (state.active && !e.target.closest(".dot")) hideTip();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") hideTip(); });

  // ---------- Tabs ----------
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () {
      state.interacted = true;
      clearTimers();
      setView(t.dataset.view);
    });
    t.addEventListener("keydown", function (e) {
      var dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      var next = tabs[(i + dir + tabs.length) % tabs.length];
      next.focus();
      next.click();
    });
  });
  replayBtn.addEventListener("click", function () {
    state.interacted = true;
    playShift();
  });

  // ---------- Resize ----------
  var resizeTimer = null;
  var lastW = plot.clientWidth;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (plot.clientWidth === lastW) return;
      lastW = plot.clientWidth;
      chart.classList.add("no-anim");
      hideTip();
      layout();
      requestAnimationFrame(function () { requestAnimationFrame(function () { chart.classList.remove("no-anim"); }); });
    }, 120);
  });

  // ---------- Init ----------
  chart.classList.add("no-anim");
  setView("first");
  requestAnimationFrame(function () { requestAnimationFrame(function () { chart.classList.remove("no-anim"); }); });

  // Play the first-year -> past-year shift once, the first time the chart scrolls into view.
  if ("IntersectionObserver" in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          io.disconnect();
          if (!state.interacted) {
            timers.push(setTimeout(function () { if (!state.interacted) setView("last"); }, 1400));
          }
        }
      });
    }, { threshold: 0.6 });
    io.observe(chart);
  }
})();
