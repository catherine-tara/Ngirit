/* ============================================================
   Ngirit — script.js
   Vanilla JS · No framework · localStorage persistence
   ============================================================ */

"use strict";

/* ── State ──────────────────────────────────────────────────── */
const STATE_KEY = "ngirit_state_v1";

const defaultState = () => ({
  income: 0,
  pct: { needs: 50, wants: 30, savings: 20 },
  allocated: false,
  spendings: []   // { id, desc, amt, cat, date }
});

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    return raw ? { ...defaultState(), ...JSON.parse(raw) } : defaultState();
  } catch { return defaultState(); }
}

function saveState() {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

/* ── Numeric input formatter ─────────────────────────────────── */
// Formats a text input with dot-thousands separator (e.g. 10.000.000).
// Raw numeric value is stored in el.dataset.raw for safe calculation reads.

function formatNumericInput(el) {
  el.addEventListener("input", () => {
    // Strip everything except digits
    const digits = el.value.replace(/\D/g, "");
    // Store raw for calculation
    el.dataset.raw = digits;
    // Display with dot separator
    el.value = digits === "" ? "" : Number(digits).toLocaleString("id-ID");
  });

  // Prevent non-numeric keys (allow control keys)
  el.addEventListener("keydown", e => {
    const allowed = [
      "Backspace","Delete","Tab","Escape","Enter",
      "ArrowLeft","ArrowRight","ArrowUp","ArrowDown",
      "Home","End"
    ];
    if (allowed.includes(e.key)) return;
    if (e.ctrlKey || e.metaKey) return; // allow Ctrl+A, Ctrl+C, etc.
    if (!/^\d$/.test(e.key)) e.preventDefault();
  });
}

// Read the raw numeric value from a formatted input (returns 0 if empty/invalid)
function getRawValue(el) {
  const raw = el.dataset.raw !== undefined ? el.dataset.raw : el.value.replace(/\D/g, "");
  const n = parseFloat(raw);
  return isNaN(n) ? 0 : n;
}

// Set a formatted numeric input's display and raw value programmatically
function setNumericValue(el, numericValue) {
  if (!numericValue) {
    el.value = "";
    el.dataset.raw = "";
    return;
  }
  const n = Math.round(numericValue);
  el.dataset.raw = String(n);
  el.value = n.toLocaleString("id-ID");
}

/* ── Helpers ─────────────────────────────────────────────────── */
const fmt = (n) =>
  "Rp\u00a0" + Math.abs(Math.round(n)).toLocaleString("id-ID");

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2);

function totalSpentByCat(cat) {
  return state.spendings
    .filter(s => s.cat === cat)
    .reduce((sum, s) => sum + s.amt, 0);
}

function budgetFor(cat) {
  return (state.income * state.pct[cat]) / 100;
}

const CAT_LABELS = { needs: "Kebutuhan", wants: "Keinginan", savings: "Tabungan" };
const CAT_EMOJI  = { needs: "🏠",        wants: "🛍️",        savings: "🏦" };

/* ── DOM refs ────────────────────────────────────────────────── */
const $ = (id) => document.getElementById(id);

const sections = {
  allocation : $("allocationSection"),
  category   : $("categorySection"),
  spending   : $("spendingSection"),
  charts     : $("chartsSection"),
  summary    : $("summarySection"),
};

/* ── Charts ──────────────────────────────────────────────────── */
let doughnutChart = null;
let barChart      = null;

const CHART_COLORS = {
  needs  : { bg: "#f43f6e", light: "rgba(244,63,110,0.15)" },
  wants  : { bg: "#f59e0b", light: "rgba(245,158,11,0.15)" },
  savings: { bg: "#2da84e", light: "rgba(45,168,78,0.15)"  }
};

function initCharts() {
  const dCtx = $("chartDoughnut").getContext("2d");
  const bCtx = $("chartBar").getContext("2d");

  const budgets = ["needs","wants","savings"].map(c => budgetFor(c));

  doughnutChart = new Chart(dCtx, {
    type: "doughnut",
    data: {
      labels: ["Kebutuhan","Keinginan","Tabungan"],
      datasets: [{
        data: budgets,
        backgroundColor: ["#f43f6e","#f59e0b","#2da84e"],
        borderColor: ["#fff","#fff","#fff"],
        borderWidth: 3,
        hoverOffset: 8
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "65%",
      plugins: {
        legend: {
          position: "bottom",
          labels: { font: { family:"Plus Jakarta Sans", size:12 }, padding:14, usePointStyle:true }
        },
        tooltip: {
          callbacks: {
            label: ctx => " " + fmt(ctx.parsed)
          }
        }
      }
    }
  });

  barChart = new Chart(bCtx, {
    type: "bar",
    data: {
      labels: ["Kebutuhan","Keinginan","Tabungan"],
      datasets: [
        {
          label: "Anggaran",
          data: budgets,
          backgroundColor: ["rgba(244,63,110,0.2)","rgba(245,158,11,0.2)","rgba(45,168,78,0.2)"],
          borderColor   : ["#f43f6e","#f59e0b","#2da84e"],
          borderWidth: 2,
          borderRadius: 8
        },
        {
          label: "Terpakai",
          data: [0,0,0],
          backgroundColor: ["rgba(244,63,110,0.7)","rgba(245,158,11,0.7)","rgba(45,168,78,0.7)"],
          borderColor   : ["#f43f6e","#f59e0b","#2da84e"],
          borderWidth: 2,
          borderRadius: 8
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "bottom",
          labels: { font:{ family:"Plus Jakarta Sans", size:12 }, padding:14, usePointStyle:true }
        },
        tooltip: {
          callbacks: {
            label: ctx => " " + ctx.dataset.label + ": " + fmt(ctx.parsed.y)
          }
        }
      },
      scales: {
        x: { grid:{ display:false }, ticks:{ font:{ family:"Plus Jakarta Sans", size:12 } } },
        y: {
          grid:{ color:"rgba(0,0,0,0.05)" },
          ticks: {
            font:{ family:"Plus Jakarta Sans", size:11 },
            callback: v => "Rp " + (v/1e6 >= 1 ? (v/1e6).toFixed(1)+"jt" : (v/1e3).toFixed(0)+"rb")
          }
        }
      }
    }
  });
}

function updateCharts() {
  if (!doughnutChart || !barChart) return;

  const budgets = ["needs","wants","savings"].map(c => budgetFor(c));
  const spent   = ["needs","wants","savings"].map(c => totalSpentByCat(c));

  doughnutChart.data.datasets[0].data = budgets;
  doughnutChart.update();

  barChart.data.datasets[0].data = budgets;
  barChart.data.datasets[1].data = spent;
  barChart.update();
}

/* ── Render helpers ──────────────────────────────────────────── */
function showSection(el) {
  el.classList.remove("hidden");
  el.classList.add("fade-in");
}

function updateCategoryCards() {
  const cats = ["needs","wants","savings"];
  cats.forEach(cat => {
    const budget  = budgetFor(cat);
    const spent   = totalSpentByCat(cat);
    const rem     = budget - spent;
    const pct     = budget > 0 ? Math.min((spent / budget) * 100, 100) : 0;
    const capCat  = cat.charAt(0).toUpperCase() + cat.slice(1);

    $(`catBudget${capCat}`).textContent = fmt(budget);
    $(`catSpent${capCat}`).textContent  = fmt(spent);
    $(`catRem${capCat}`).textContent    = rem >= 0 ? fmt(rem) : "−" + fmt(Math.abs(rem));
    $(`catRem${capCat}`).className      = "cat-val font-bold " + (rem < 0 ? "text-red-500" : "text-sage-600");
    $(`prog${capCat}`).style.width      = pct + "%";
    $(`prog${capCat}Pct`).textContent   = Math.round(pct) + "% terpakai";

    const card = $(`card${capCat}`);
    if (rem < 0) {
      card.classList.add("over-budget");
    } else {
      card.classList.remove("over-budget");
    }
  });
}

function updateSummary() {
  const totalBudget = state.income;
  const totalSpent  = state.spendings.reduce((s, x) => s + x.amt, 0);
  const totalRem    = totalBudget - totalSpent;
  const pct         = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;

  $("sumIncome").textContent = fmt(state.income);
  $("sumSpent").textContent  = fmt(totalSpent);
  $("sumRem").textContent    = totalRem >= 0 ? fmt(totalRem) : "−" + fmt(Math.abs(totalRem));
  $("sumRem").className      = "summary-val " + (totalRem < 0 ? "text-red-500" : "text-sage-600");
  $("sumPct").textContent    = Math.round(pct) + "%";
  $("sumPct").className      = "summary-val " + (pct > 90 ? "text-red-500" : pct > 70 ? "text-yellow-500" : "text-sage-600");

  // Coach tip
  let tip = "";
  if (pct >= 100)      tip = "Hati-hati! Pengeluaranmu sudah melebihi anggaran bulan ini. Coba tahan dulu ya! 🌸";
  else if (pct >= 80)  tip = "Wah, sudah " + Math.round(pct) + "% terpakai. Yuk lebih hemat untuk sisa bulan ini! 💪";
  else if (pct >= 50)  tip = "Separuh anggaran sudah terpakai. Kamu masih on track — tetap semangat! ✨";
  else if (pct > 0)    tip = "Keren! Pengeluaranmu masih terkendali. Terus jaga disiplin keuanganmu! 🎉";
  else                 tip = "Belum ada pengeluaran tercatat. Ayo mulai catat agar bisa ngirit lebih baik! 📋";

  $("coachTipText").textContent = tip;
}

function renderSpendingList() {
  const container = $("spendList");
  const empty     = $("emptySpend");

  // Remove all spend items but keep empty notice
  container.querySelectorAll(".spend-item").forEach(el => el.remove());

  if (state.spendings.length === 0) {
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");

  // Render newest first
  [...state.spendings].reverse().forEach(s => {
    const el = document.createElement("div");
    el.className = "spend-item fade-in";
    el.dataset.id = s.id;

    const dateStr = new Date(s.date).toLocaleDateString("id-ID", {
      day:"numeric", month:"short", year:"numeric"
    });

    el.innerHTML = `
      <div class="spend-left">
        <span class="spend-badge badge-${s.cat}">${CAT_EMOJI[s.cat]} ${CAT_LABELS[s.cat]}</span>
        <div class="min-w-0">
          <p class="spend-desc">${escHtml(s.desc)}</p>
          <p class="spend-date">${dateStr}</p>
        </div>
      </div>
      <span class="spend-amt">${fmt(s.amt)}</span>
      <button class="btn-del" data-id="${s.id}" title="Hapus">✕</button>
    `;
    container.appendChild(el);
  });

  // Delete handlers
  container.querySelectorAll(".btn-del").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.id;
      state.spendings = state.spendings.filter(s => s.id !== id);
      saveState();
      refreshAll();
    });
  });
}

function escHtml(str) {
  return str.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

function refreshAll() {
  renderSpendingList();
  updateCategoryCards();
  updateSummary();
  updateCharts();
}

/* ── Toast ───────────────────────────────────────────────────── */
let _toastTimer = null;

function showToast(msg, type = "success", duration = 3000) {
  const el = $("toastNotif");
  el.textContent = msg;
  el.className = `toast toast-${type}`;   // removes "hidden", applies colour
  // Reset any running timer
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => {
    el.classList.add("hidden");
  }, duration);
}

/* ── CSV helpers ─────────────────────────────────────────────── */
// Escape a single CSV field: wrap in quotes if it contains comma/quote/newline
function csvEscape(val) {
  const s = String(val ?? "");
  if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

// Parse one CSV line respecting quoted fields
function csvParseLine(line) {
  const fields = [];
  let cur = "", inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuote) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQuote = false;
      else cur += ch;
    } else {
      if (ch === '"') inQuote = true;
      else if (ch === ',') { fields.push(cur); cur = ""; }
      else cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

/* ── Export CSV ──────────────────────────────────────────────── */
function exportCSV() {
  if (!state.spendings.length) {
    showToast("⚠️ Belum ada transaksi untuk diekspor.", "error");
    return;
  }

  const header = ["id", "deskripsi", "nominal", "kategori", "tanggal_iso", "tanggal"];
  const rows   = state.spendings.map(s => [
    csvEscape(s.id),
    csvEscape(s.desc),
    csvEscape(s.amt),
    csvEscape(s.cat),
    csvEscape(s.date),                                                    // Unix ms — for import
    csvEscape(new Date(s.date).toLocaleDateString("id-ID", {             // Human-readable — info only
      day: "numeric", month: "long", year: "numeric"
    }))
  ]);

  const csv      = [header, ...rows].map(r => r.join(",")).join("\r\n");
  const blob     = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" }); // BOM for Excel
  const url      = URL.createObjectURL(blob);
  const a        = document.createElement("a");
  const fileName = "ngirit_transaksi_" + new Date().toISOString().slice(0, 10) + ".csv";

  a.href     = url;
  a.download = fileName;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showToast("📥 " + state.spendings.length + " transaksi berhasil diekspor!", "success");
}

/* ── Import CSV ──────────────────────────────────────────────── */
function importCSV(file) {
  if (!state.allocated) {
    showToast("⚠️ Tetapkan pendapatan & alokasi terlebih dahulu sebelum import.", "error", 4000);
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const text  = e.target.result.replace(/^\uFEFF/, ""); // strip BOM
      const lines = text.split(/\r?\n/).filter(l => l.trim() !== "");

      if (lines.length < 2) {
        showToast("❌ File CSV kosong atau tidak valid.", "error");
        return;
      }

      // Validate header (first row)
      const headerFields = csvParseLine(lines[0]).map(f => f.trim().toLowerCase());
      const idIdx   = headerFields.indexOf("id");
      const descIdx = headerFields.indexOf("deskripsi");
      const amtIdx  = headerFields.indexOf("nominal");
      const catIdx  = headerFields.indexOf("kategori");
      const dateIdx = headerFields.indexOf("tanggal_iso");

      if ([idIdx, descIdx, amtIdx, catIdx, dateIdx].includes(-1)) {
        showToast("❌ Format CSV tidak sesuai. Gunakan file yang diekspor dari Ngirit.", "error", 4500);
        return;
      }

      const existingIds  = new Set(state.spendings.map(s => s.id));
      const validCats    = new Set(["needs", "wants", "savings"]);
      let   imported     = 0;
      let   skippedDup   = 0;
      let   skippedBad   = 0;

      for (let i = 1; i < lines.length; i++) {
        const fields = csvParseLine(lines[i]);
        const id     = (fields[idIdx]   ?? "").trim();
        const desc   = (fields[descIdx] ?? "").trim();
        const amt    = parseFloat((fields[amtIdx] ?? "").trim());
        const cat    = (fields[catIdx]  ?? "").trim().toLowerCase();
        const dateMs = parseInt((fields[dateIdx] ?? "").trim(), 10);

        // Skip duplicates
        if (existingIds.has(id)) { skippedDup++; continue; }

        // Validate
        if (!id || !desc || isNaN(amt) || amt <= 0 || !validCats.has(cat) || isNaN(dateMs)) {
          skippedBad++;
          continue;
        }

        state.spendings.push({ id, desc, amt, cat, date: dateMs });
        existingIds.add(id);
        imported++;
      }

      saveState();
      refreshAll();

      // Build result message
      let msg = "📤 Import selesai: " + imported + " transaksi ditambahkan.";
      if (skippedDup) msg += " (" + skippedDup + " duplikat dilewati)";
      if (skippedBad) msg += " (" + skippedBad + " baris tidak valid dilewati)";

      const type = imported > 0 ? "success" : "error";
      showToast(msg, type, 5000);

    } catch (err) {
      showToast("❌ Gagal membaca file CSV: " + err.message, "error", 5000);
    }
  };

  reader.onerror = () => showToast("❌ Gagal membuka file.", "error");
  reader.readAsText(file, "UTF-8");
}

/* ── Income setup ────────────────────────────────────────────── */
$("btnSetIncome").addEventListener("click", () => {
  const val = getRawValue($("incomeInput"));
  if (!val || val <= 0) {
    shakeEl($("incomeInput"));
    return;
  }
  state.income = val;
  saveState();

  $("incomeDisplayValue").textContent = fmt(val);
  $("incomeDisplay").classList.remove("hidden");

  // Sync allocation amounts immediately
  updateAllocAmounts();
  showSection(sections.allocation);
});

$("incomeInput").addEventListener("keydown", e => {
  if (e.key === "Enter") $("btnSetIncome").click();
});

/* ── Allocation sliders ──────────────────────────────────────── */
function updateAllocAmounts() {
  const p = state.pct;
  $("pctNeedsVal").textContent   = p.needs + "%";
  $("pctWantsVal").textContent   = p.wants + "%";
  $("pctSavingsVal").textContent = p.savings + "%";

  $("amtNeeds").textContent   = fmt(state.income * p.needs   / 100);
  $("amtWants").textContent   = fmt(state.income * p.wants   / 100);
  $("amtSavings").textContent = fmt(state.income * p.savings / 100);

  const total = p.needs + p.wants + p.savings;
  if (total !== 100) {
    $("pctWarning").classList.remove("hidden");
    $("pctTotal").textContent = total;
    $("btnConfirmAlloc").disabled = true;
    $("btnConfirmAlloc").style.opacity = "0.5";
  } else {
    $("pctWarning").classList.add("hidden");
    $("btnConfirmAlloc").disabled = false;
    $("btnConfirmAlloc").style.opacity = "1";
  }
}

// Slider sync: changing one adjusts the others proportionally
function makeSliderHandler(changed, others) {
  return function() {
    const newVal = parseInt(this.value);
    const remaining = 100 - newVal;

    // Distribute remaining to others proportionally
    const prevOthersTotal = others.reduce((s, k) => s + state.pct[k], 0);
    if (prevOthersTotal > 0) {
      others.forEach(k => {
        let share = Math.round((state.pct[k] / prevOthersTotal) * remaining);
        share = Math.max(10, Math.min(80, share));
        state.pct[k] = share;
        $("pct" + k.charAt(0).toUpperCase() + k.slice(1)).value = share;
      });
      // Fix rounding drift
      const drift = 100 - newVal - others.reduce((s, k) => s + state.pct[k], 0);
      state.pct[others[0]] = Math.max(10, state.pct[others[0]] + drift);
      $("pct" + others[0].charAt(0).toUpperCase() + others[0].slice(1)).value = state.pct[others[0]];
    }

    state.pct[changed] = newVal;
    saveState();
    updateAllocAmounts();
  };
}

$("pctNeeds").addEventListener("input",   makeSliderHandler("needs",   ["wants","savings"]));
$("pctWants").addEventListener("input",   makeSliderHandler("wants",   ["needs","savings"]));
$("pctSavings").addEventListener("input", makeSliderHandler("savings", ["needs","wants"]));

$("btnConfirmAlloc").addEventListener("click", () => {
  const total = state.pct.needs + state.pct.wants + state.pct.savings;
  if (total !== 100) return;

  state.allocated = true;
  saveState();

  showSection(sections.category);
  showSection(sections.spending);
  showSection(sections.charts);
  showSection(sections.summary);

  updateCategoryCards();
  updateSummary();

  if (!doughnutChart) {
    initCharts();
  } else {
    updateCharts();
  }
});

/* ── Spending form ───────────────────────────────────────────── */
$("btnAddSpend").addEventListener("click", () => {
  const desc = $("spendDesc").value.trim();
  const amt  = getRawValue($("spendAmt"));
  const cat  = $("spendCat").value;

  if (!desc) { shakeEl($("spendDesc")); return; }
  if (!amt || amt <= 0) { shakeEl($("spendAmt")); return; }

  state.spendings.push({ id: uid(), desc, amt, cat, date: Date.now() });
  saveState();

  $("spendDesc").value = "";
  setNumericValue($("spendAmt"), 0);
  $("spendCat").value  = "needs";

  refreshAll();
});

$("spendAmt").addEventListener("keydown", e => {
  if (e.key === "Enter") $("btnAddSpend").click();
});

/* ── Reset ───────────────────────────────────────────────────── */
$("btnReset").addEventListener("click", () => {
  if (!confirm("Yakin ingin mereset semua data? Tindakan ini tidak bisa dibatalkan.")) return;

  localStorage.removeItem(STATE_KEY);
  state = defaultState();

  // Hide all dynamic sections
  Object.values(sections).forEach(el => el.classList.add("hidden"));

  // Reset income
  setNumericValue($("incomeInput"), 0);
  $("incomeDisplay").classList.add("hidden");

  // Reset sliders
  $("pctNeeds").value   = 50;
  $("pctWants").value   = 30;
  $("pctSavings").value = 20;

  // Destroy charts
  if (doughnutChart) { doughnutChart.destroy(); doughnutChart = null; }
  if (barChart)      { barChart.destroy();      barChart      = null; }

  renderSpendingList();
});

/* ── Shake feedback ─────────────────────────────────────────── */
function shakeEl(el) {
  el.style.animation = "none";
  el.style.borderColor = "#f43f6e";
  el.style.boxShadow = "0 0 0 3px rgba(244,63,110,0.25)";
  setTimeout(() => {
    el.style.borderColor = "";
    el.style.boxShadow = "";
  }, 1000);
  el.focus();
}

/* ── Restore state on load ───────────────────────────────────── */
function restoreFromState() {
  if (state.income > 0) {
    setNumericValue($("incomeInput"), state.income);
    $("incomeDisplayValue").textContent = fmt(state.income);
    $("incomeDisplay").classList.remove("hidden");

    // Restore sliders
    $("pctNeeds").value   = state.pct.needs;
    $("pctWants").value   = state.pct.wants;
    $("pctSavings").value = state.pct.savings;
    updateAllocAmounts();

    showSection(sections.allocation);
  }

  if (state.allocated) {
    showSection(sections.category);
    showSection(sections.spending);
    showSection(sections.charts);
    showSection(sections.summary);

    updateCategoryCards();
    updateSummary();
    renderSpendingList();

    // Init charts after DOM is ready
    requestAnimationFrame(() => {
      initCharts();
      updateCharts();
    });
  }
}

/* ── Init ────────────────────────────────────────────────────── */
document.addEventListener("DOMContentLoaded", () => {
  // Attach dot-thousands formatter to all numeric money inputs
  formatNumericInput($("incomeInput"));
  formatNumericInput($("spendAmt"));

  // Export CSV
  $("btnExportCSV").addEventListener("click", exportCSV);

  // Import CSV — button opens the hidden file picker
  $("btnImportCSV").addEventListener("click", () => {
    $("csvFileInput").value = "";   // allow re-selecting the same file
    $("csvFileInput").click();
  });

  $("csvFileInput").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) importCSV(file);
  });

  restoreFromState();
});
