import { buildBriefing } from "./briefing.js";
import { packBriefing } from "./pack-briefing.js";
import { groupOf, iconOf } from "./category-groups.js";
import {
  emptyLedger,
  parseMoney,
  money,
  addTransaction,
  editTransaction,
  reverseTransaction,
  saveWallet,
  saveCategory,
  renameGroup,
  summarize,
} from "./domain.js";
import { showcaseLedger } from "./showcase.js";
import { analyze } from "./analytics.js";
import { readWorkbook, writeWorkbook, exportReport } from "./workbook.js";
import { renderApp, renderDialog } from "./ui.js";
import { renderPrintReport } from "./print-report.js";
import { FileSession, pickerOptions, fingerprint } from "./file-store.js";

const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const initialDate = today();
const state = {
  ledger: showcaseLedger(),
  summary: null,
  view: "dashboard",
  filter: {
    start: initialDate.slice(0, 7) + "-01",
    end: initialDate,
    walletIds: [],
  },
  search: "",
  mode: "demo",
  fileName: "",
  actor: "ผู้ทดลอง",
  dirty: false,
  busy: false,
  message: "",
};
let session = null;
let lastFocus = null;
const app = document.getElementById("app");
const editor = document.getElementById("editor");
const brief = document.getElementById("brief");
let previewPages = [],
  previewURLs = [];
function releaseBriefing() {
  previewURLs.forEach((url) => URL.revokeObjectURL(url));
  previewURLs = [];
  previewPages = [];
  brief.replaceChildren();
}
brief.addEventListener("close", releaseBriefing);
async function showBriefing() {
  if (state.summaryError) throw new Error(state.summaryError);
  if (!state.summary.wallets.length)
    throw new Error("กรุณาเลือกบัญชีที่มีข้อมูล");
  if (state.busy) return;
  closePopups();
  releaseBriefing();
  state.busy = true;
  render();
  try {
    previewPages = await buildBriefing(state);
    if (!previewPages.length)
      throw new Error("สร้างสรุปไม่สำเร็จ กรุณาลองอีกครั้ง");
    previewURLs = previewPages.map((page) => URL.createObjectURL(page));
    brief.innerHTML = `<div class="brief-bar">
      <div><h2 id="brief-title">สรุปสำหรับผู้บริหาร</h2><p>${state.mode === "demo" ? "ข้อมูลตัวอย่าง · " : ""}${state.dirty ? "ฉบับร่าง · " : ""}${previewPages.length} หน้า · เฉพาะยอดรวมและกราฟ</p></div>
      <div class="brief-buttons">
        <button type="button" class="button" data-action="brief-save" data-id="png">${previewPages.length === 1 ? "บันทึกภาพ PNG" : "ภาพ PNG ทุกหน้า (ZIP)"}</button>
        <button type="button" class="button primary" data-action="brief-save" data-id="pdf">ดาวน์โหลด PDF</button>
        <button type="button" class="icon-button" data-action="brief-close" aria-label="ปิดตัวอย่าง">×</button>
      </div></div><p class="brief-alert" role="status"></p><div class="preview-pages"></div>`;
    const pages = brief.querySelector(".preview-pages");
    for (const [i, url] of previewURLs.entries()) {
      const img = document.createElement("img");
      img.alt = "สรุปยอดเงินพร้อมกราฟ หน้า " + (i + 1);
      img.src = url;
      pages.append(img);
    }
    brief.showModal();
    pages.scrollTop = 0;
  } catch (error) {
    releaseBriefing();
    throw error;
  } finally {
    state.busy = false;
    render();
  }
}
async function saveBriefing(format) {
  if (!brief.open || !previewPages.length) return;
  const alert = brief.querySelector(".brief-alert");
  const controls = brief.querySelectorAll("button");
  controls.forEach((b) => (b.disabled = true));
  alert.textContent = "กำลังเตรียมไฟล์…";
  const pages = previewPages;
  try {
    const { bytes, extension, type } = await packBriefing(pages, format);
    if (brief.open && pages === previewPages) {
      const label =
        (state.mode === "demo" ? "ตัวอย่าง-" : "") +
        (state.dirty ? "ร่าง-" : "");
      download(
        bytes,
        `${label}สรุปผู้บริหาร-${state.filter.start}-${state.filter.end}.${extension}`,
        type,
      );
      alert.textContent = "เริ่มดาวน์โหลดแล้ว";
    }
  } catch (error) {
    alert.textContent = error.message || "ดาวน์โหลดไม่สำเร็จ กรุณาลองอีกครั้ง";
  } finally {
    controls.forEach((b) => (b.disabled = false));
  }
}

function changeTheme(theme) {
  state.theme = theme;
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem("mirai-color-theme", theme);
  } catch {}
}
function themeOnOpen() {
  try {
    const value = localStorage.getItem("mirai-color-theme");
    if (value === "light" || value === "dark") return value;
  } catch {}
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function render() {
  document.getElementById("print-report").replaceChildren();
  try {
    state.summary = summarize(state.ledger, state.filter);
    state.summaryError = "";
  } catch (error) {
    state.summaryError = error.message;
    state.summary = {
      opening: 0,
      income: 0,
      expense: 0,
      transferIn: 0,
      transferOut: 0,
      closing: 0,
      net: 0,
      wallets: [],
      categories: [],
      transactions: [],
    };
  }
  app.innerHTML = renderApp(state);
  if (state.summaryError) {
    const banner = document.createElement("p");
    banner.className = "notice error";
    banner.setAttribute("role", "alert");
    banner.textContent = state.summaryError;
    document.querySelector("#main, #main-content")?.prepend(banner);
  }
}
function message(text) {
  state.message = text;
  render();
}
function requireActor() {
  if (!state.actor.trim())
    throw new Error("กรุณากรอกชื่อผู้บันทึกด้านบนก่อนทำรายการ");
}
function confirmDiscard() {
  return (
    !state.dirty ||
    window.confirm("ยังไม่ได้บันทึกลงไฟล์ ต้องการทิ้งการแก้ไขหรือไม่?")
  );
}
function fileSupport() {
  if (
    !window.isSecureContext ||
    !window.showOpenFilePicker ||
    !window.showSaveFilePicker
  )
    throw new Error(
      "เบราว์เซอร์นี้ไม่รองรับการบันทึกกลับไฟล์ กรุณาเปิด HTML ใน Microsoft Edge หรือ Google Chrome บน Windows",
    );
}
function closeDialog() {
  editor.close();
  editor.innerHTML = "";
  lastFocus?.focus();
}
function openDialog(kind, record) {
  lastFocus = document.activeElement;
  editor.innerHTML = renderDialog(kind, state.ledger, record);
  if (state.mode === "demo") {
    editor.querySelector(".section-kicker").textContent =
      "CIBX Accounting · ข้อมูลตัวอย่าง";
    editor.querySelector(".dialog-save-note").textContent =
      "การทดลองนี้ไม่เขียนลงไฟล์ Excel ของทีม";
  }
  if (
    kind === "transaction" &&
    !record &&
    state.filter.walletIds.length === 1
  ) {
    const field = editor.querySelector('[name="walletId"]');
    if (
      field &&
      [...field.options].some(
        (o) => o.value === state.filter.walletIds[0] && !o.disabled,
      )
    )
      field.value = state.filter.walletIds[0];
  }
  editor.setAttribute("aria-labelledby", "dialog-title");
  editor.showModal();
  updateTypeFields();
  editor
    .querySelector("form :is(input:not([type=hidden]),select):enabled")
    ?.focus();
}
function updateTypeFields() {
  const type = editor.querySelector("[name=type]")?.value;
  for (const el of editor.querySelectorAll("[data-field-group]")) {
    el.hidden =
      el.dataset.fieldGroup === "transfer"
        ? type !== "transfer"
        : type === "transfer";
    for (const field of el.querySelectorAll("input,select"))
      field.disabled = el.hidden;
  }
  const category = editor.querySelector("[name=categoryId]");
  if (category) {
    for (const group of category.querySelectorAll("optgroup"))
      group.hidden = group.dataset.kind !== type;
    for (const option of category.options) {
      const c = state.ledger.categories.find((x) => x.id === option.value);
      option.hidden = !!c && c.type !== type;
      option.disabled = option.hidden;
    }
    if (category.selectedOptions[0]?.disabled) category.value = "";
  }
}
function download(
  bytes,
  name,
  type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function busy(work) {
  if (state.busy) return;
  state.busy = true;
  render();
  try {
    await work();
  } catch (error) {
    if (error.name !== "AbortError")
      state.message = {
        type: "error",
        text: error.message || "ดำเนินการไม่สำเร็จ",
      };
  } finally {
    state.busy = false;
    render();
  }
}
async function openFile() {
  if (!confirmDiscard()) return;
  fileSupport();
  const [handle] = await window.showOpenFilePicker(pickerOptions);
  await busy(async () => {
    const next = new FileSession(handle, readWorkbook, writeWorkbook);
    const ledger = await next.load();
    session = next;
    state.ledger = ledger;
    if (state.mode === "demo") state.actor = "";
    state.mode = "file";
    state.newBook = false;
    state.view = "dashboard";
    state.fileName = handle.name;
    state.dirty = false;
    state.message = "";
    adjustPeriod();
  });
}
function clearDrill(restore = false) {
  if (restore && state.returnFilter) state.filter = state.returnFilter;
  state.returnFilter = null;
  resetList();
}
function resetList() {
  state.search =
    state.drillType =
    state.drillGroup =
    state.drillCategory =
    state.entryStatus =
    state.sortOrder =
      "";
  state.amountMin = state.amountMax = null;
}
function adjustPeriod(months = 0, wallets = [], keepList = false) {
  const selected = (id) => !wallets.length || wallets.includes(id);
  const starts = state.ledger.wallets
    .filter((w) => selected(w.id))
    .map((w) => w.openingDate)
    .sort();
  const last = state.ledger.transactions.reduce(
    (end, t) =>
      (selected(t.walletId) || selected(t.toWalletId)) && t.date > end
        ? t.date
        : end,
    "",
  );
  const coverage = starts.at(-1) || today().slice(0, 7) + "-01";
  const end = (last || today()) > coverage ? last || today() : coverage;
  const first = new Date(end + "T00:00:00Z");
  first.setUTCDate(1);
  first.setUTCMonth(first.getUTCMonth() - months + 1);
  const start =
    months && first.toISOString().slice(0, 10) > coverage
      ? first.toISOString().slice(0, 10)
      : coverage;
  state.filter = { start, end, walletIds: wallets };
  if (!keepList) clearDrill();
}
function goTo(view) {
  state.view = view;
  state.message = "";
  render();
  document.getElementById("main")?.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: "instant" });
}
function closePopups(except = null) {
  document.querySelectorAll("details.popup[open]").forEach((el) => {
    if (el !== except) el.open = false;
  });
}
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || editor.open || brief.open) return;
  const open = document.querySelector("details.popup[open]");
  if (open) {
    closePopups();
    open.querySelector("summary")?.focus();
  }
});
document.addEventListener("focusin", (event) =>
  closePopups(event.target.closest("details.popup")),
);
async function save() {
  if (state.mode !== "file")
    throw new Error("โหมดตัวอย่างไม่บันทึกลงสมุดบัญชีจริง");
  if (!session) {
    fileSupport();
    const handle = await window.showSaveFilePicker({
      ...pickerOptions,
      suggestedName: "CIBX Accounting.xlsx",
    });
    const existing = await handle.getFile();
    if (existing.size !== 0)
      throw new Error(
        "กรุณาเลือกชื่อไฟล์ใหม่ เพื่อไม่ให้เขียนทับสมุดบัญชีที่มีข้อมูลอยู่แล้ว",
      );
    session = new FileSession(handle, readWorkbook, writeWorkbook);
    session.hash = await fingerprint(await existing.arrayBuffer());
    state.fileName = handle.name;
    state.newBook = false;
  }
  await busy(async () => {
    await session.save(state.ledger);
    state.dirty = false;
    state.message =
      "บันทึกและตรวจสอบไฟล์แล้ว กรุณารอให้ OneDrive ซิงก์เสร็จก่อนส่งต่อ";
  });
}
function printReport() {
  if (state.summaryError) throw new Error(state.summaryError);
  window.print();
}
// This also covers keyboard printing. Never reuse markup from an earlier workbook.
window.addEventListener("beforeprint", () => {
  const report = document.getElementById("print-report");
  report.replaceChildren();
  if (brief.open && previewURLs.length) {
    report.classList.add("printed-brief");
    for (const url of previewURLs) {
      const img = document.createElement("img");
      img.src = url;
      report.append(img);
    }
    return;
  }
  report.classList.remove("printed-brief");
  if (state.summaryError || state.busy) {
    report.textContent =
      state.summaryError || "กรุณารอให้ดำเนินการเสร็จก่อนพิมพ์";
    return;
  }
  report.innerHTML = renderPrintReport(state.ledger, state.filter, {
    isDemo: state.mode === "demo",
    isDraft: state.dirty,
  });
});
window.addEventListener("afterprint", () => {
  document.getElementById("print-report").replaceChildren();
});
document.addEventListener("click", async (event) => {
  closePopups(event.target.closest("details.popup"));
  const nav = event.target.closest("[data-view]");
  if (nav) {
    if (state.busy) return;
    clearDrill(true);
    goTo(nav.dataset.view);
    return;
  }
  const button = event.target.closest("[data-action]");
  if (!button || button.disabled || state.busy) return;
  const action = button.dataset.action,
    id = button.dataset.id;
  try {
    if (action === "briefing") return await showBriefing();
    if (action === "brief-save") return await saveBriefing(id);
    if (action === "brief-close") {
      brief.close();
      return;
    }
    if (action === "theme") {
      changeTheme(state.theme === "dark" ? "light" : "dark");
      render();
      document.querySelector(".theme-button")?.focus({ preventScroll: true });
      return;
    }
    const modes = {
      "chart-mode": "chartMode",
      "category-mode": "categoryMode",
      "pie-level": "pieLevel",
      "stack-level": "stackLevel",
      "stack-mode": "stackMode",
      "manage-mode": "manageType",
      "list-mode": "drillType",
    };
    if (Object.hasOwn(modes, action)) {
      if (action === "list-mode") {
        state.drillGroup = state.drillCategory = "";
      }
      state[modes[action]] = id === "all" ? "" : id;
      render();
      document
        .querySelector(`[data-action="${action}"][aria-pressed="true"]`)
        ?.focus({ preventScroll: true });
      return;
    }
    if (action === "period") {
      adjustPeriod(
        id === "all" ? 0 : Number(id),
        state.filter.walletIds,
        state.view === "transactions",
      );
      goTo(state.view);
      return;
    }
    if (action === "back-dashboard") {
      clearDrill(true);
      goTo("dashboard");
      return;
    }
    if (action === "clear-drill") {
      resetList();
      goTo("transactions");
      return;
    }
    if (action.startsWith("drill-")) {
      clearDrill();
      state.returnFilter = state.filter;
      if (action === "drill-type") state.drillType = id || "";
      if (action === "drill-wallet")
        state.filter = { ...state.filter, walletIds: [id] };
      if (action === "drill-group" || action === "drill-category") {
        const c =
          action === "drill-category"
            ? state.ledger.categories.find((c) => c.id === id)
            : null;
        state.drillType = button.dataset.type || c?.type || "";
        state.drillCategory = c?.id || "";
        state.drillGroup = c ? groupOf(c) : id;
      }
      if (action === "drill-period" || button.dataset.period != null) {
        const index = Number(button.dataset.period ?? id);
        const { start, end } = analyze(
          state.ledger,
          state.filter,
          state.summary,
        ).series[index];
        state.filter = { ...state.filter, start, end };
      }
      goTo("transactions");
      return;
    }
    if (action === "close-dialog") {
      closeDialog();
      return;
    }
    if (action === "open") await openFile();
    else if (action === "new") {
      if (!confirmDiscard()) return;
      session = null;
      state.ledger = emptyLedger();
      clearDrill();
      if (state.mode === "demo") state.actor = "";
      state.mode = "file";
      state.newBook = true;
      state.fileName = "สมุดบัญชีใหม่";
      state.dirty = true;
      state.view = "wallets";
      state.filter = {
        start: today().slice(0, 7) + "-01",
        end: today(),
        walletIds: [],
      };
      message(
        "เริ่มด้วยการเพิ่มบัญชีและยอดตั้งต้นที่ตรวจสอบแล้ว จากนั้นบันทึกเป็น Excel ใหม่",
      );
    } else if (action === "save") await save();
    else if (action === "reload") {
      if (!session) throw new Error("ยังไม่ได้เลือกไฟล์ Excel");
      if (!confirmDiscard()) return;
      await busy(async () => {
        state.ledger = await session.load();
        adjustPeriod();
        state.dirty = false;
        state.message = "เปิดไฟล์ล่าสุดในเครื่องแล้ว";
      });
    } else if (action === "close-file") {
      if (!confirmDiscard()) return;
      session = null;
      state.ledger = showcaseLedger();
      state.actor = "ผู้ทดลอง";
      state.mode = "demo";
      state.view = "dashboard";
      adjustPeriod();
      state.dirty = false;
      state.fileName = "";
      message("ปิดสมุดบัญชีแล้ว ขณะนี้แสดงข้อมูลตัวอย่าง");
    } else if (action === "add-transaction") {
      requireActor();
      if (!state.ledger.wallets.length)
        throw new Error("กรุณาเพิ่มบัญชีก่อนบันทึกรายการ");
      openDialog("transaction");
    } else if (action === "edit-transaction") {
      requireActor();
      openDialog(
        "transaction",
        state.ledger.transactions.find((t) => t.id === id),
      );
    } else if (action === "reverse-transaction") {
      requireActor();
      openDialog(
        "reversal",
        state.ledger.transactions.find((t) => t.id === id),
      );
    } else if (action === "add-wallet" || action === "edit-wallet") {
      requireActor();
      openDialog(
        "wallet",
        state.ledger.wallets.find((w) => w.id === id),
      );
    } else if (
      ["new-group", "rename-group", "add-category", "edit-category"].includes(
        action,
      )
    ) {
      requireActor();
      const type = state.manageType || "expense";
      if (action === "rename-group") openDialog("group", { type, group: id });
      else if (action === "edit-category")
        openDialog(
          "category",
          state.ledger.categories.find((c) => c.id === id),
        );
      else {
        const sibling = state.ledger.categories.find(
          (c) => c.type === type && groupOf(c) === id,
        );
        openDialog("category", {
          type,
          group: id || "",
          icon: sibling ? iconOf(sibling) : "other",
          createGroup: action === "new-group",
        });
      }
    } else if (action === "export-excel") {
      if (state.summaryError) throw new Error(state.summaryError);
      await busy(async () =>
        download(
          await exportReport(state.ledger, state.filter, {
            isDemo: state.mode === "demo",
            isDraft: state.dirty,
          }),
          `${state.mode === "demo" ? "ตัวอย่าง-" : ""}${state.dirty ? "ร่าง-" : ""}สรุปบัญชี-${state.filter.start}-${state.filter.end}.xlsx`,
        ),
      );
    } else if (action === "export-pdf") printReport();
    else if (action === "copy-draft")
      await busy(async () =>
        download(
          await writeWorkbook(state.ledger),
          `สำเนาร่าง-${today()}.xlsx`,
        ),
      );
    else if (action === "guide") {
      state.view = "guide";
      render();
    }
  } catch (error) {
    if (error.name !== "AbortError") {
      message({ type: "error", text: error.message });
      window.scrollTo({ top: 0, behavior: "instant" });
      if (!state.actor.trim()) document.getElementById("actor")?.focus();
    }
  }
});
document.addEventListener("input", (event) => {
  if (event.target.id === "actor") {
    state.actor = event.target.value;
  }
  if (event.target.id === "transaction-search" && !event.isComposing) {
    state.search = event.target.value;
    const selection = event.target.selectionStart;
    render();
    const input = document.getElementById("transaction-search");
    input?.focus({ preventScroll: true });
    input?.setSelectionRange(selection, selection);
  }
});
document.addEventListener("change", (event) => {
  const input = event.target;
  if (["entry-group", "entry-category", "entry-sort"].includes(input.id)) {
    if (input.id === "entry-group") {
      state.drillGroup = input.value;
      state.drillCategory = "";
    }
    if (input.id === "entry-category") {
      state.drillCategory = input.value;
      const cat = state.ledger.categories.find((c) => c.id === input.value);
      if (cat) state.drillGroup = groupOf(cat);
    }
    if (input.id === "entry-sort") state.sortOrder = input.value;
    render();
    document.getElementById(input.id)?.focus({ preventScroll: true });
    return;
  }
  if (input.id === "category-type") {
    editor.querySelector('[name="group"]').value = "";
    const list = editor.querySelector("#main-groups");
    list.replaceChildren();
    for (const group of new Set(
      state.ledger.categories
        .filter((c) => c.type === input.value)
        .map(groupOf),
    )) {
      list.append(new Option(group, group));
    }
  }
  if (event.target.id === "wallet-filter") {
    state.filter = {
      ...state.filter,
      walletIds: event.target.value ? [event.target.value] : [],
    };
    state.message = "";
    render();
    document.getElementById("wallet-filter")?.focus({ preventScroll: true });
    return;
  }
  if (editor.contains(event.target) && event.target.name === "type")
    updateTypeFields();
});
document.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  const formId = form.getAttribute("id");
  const fields = Object.fromEntries(new FormData(form));
  if (formId === "limits") {
    try {
      const min = fields.min.trim() ? parseMoney(fields.min) : null;
      const max = fields.max.trim() ? parseMoney(fields.max) : null;
      if (min < 0 || max < 0)
        throw new Error("กรุณาระบุยอดเป็นศูนย์หรือจำนวนบวก");
      if (min != null && max != null && min > max)
        throw new Error("ยอดต่ำสุดต้องไม่เกินยอดสูงสุด");
      state.amountMin = min;
      state.amountMax = max;
      state.entryStatus = form.querySelector("#entry-status").value;
      render();
    } catch (error) {
      form.querySelector(".form-error").textContent = error.message;
    }
    return;
  }
  if (formId === "filter-form") {
    state.filter = {
      start: fields.start,
      end: fields.end,
      walletIds: state.filter.walletIds,
    };
    state.message = "";
    render();
    return;
  }
  if (formId === "month-form") {
    fields.month =
      String(Number(fields.buddhistYear) - 543) + "-" + fields.monthNo;
    if (!/^\d{4}-\d{2}$/.test(fields.month || "")) {
      message("กรุณาเลือกเดือนสำหรับรายงาน");
      return;
    }
    const [year, month] = fields.month.split("-").map(Number);
    if (month < 1 || month > 12) {
      message("เดือนไม่ถูกต้อง");
      return;
    }
    const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    state.filter = { ...state.filter, start: fields.month + "-01", end };
    state.message = "";
    render();
    return;
  }
  if (!editor.contains(form)) return;
  try {
    requireActor();
    let next;
    if (formId === "transaction-form") {
      const input = {
        date: fields.date,
        type: fields.type,
        walletId: fields.walletId,
        toWalletId: fields.type === "transfer" ? fields.toWalletId : "",
        amountSatang: parseMoney(fields.amount),
        categoryId: fields.type === "transfer" ? "" : fields.categoryId,
        description: fields.description,
        reference: fields.reference || "",
      };
      next = fields.id
        ? editTransaction(
            state.ledger,
            fields.id,
            input,
            state.actor,
            fields.reason,
          )
        : addTransaction(state.ledger, input, state.actor);
    } else if (formId === "wallet-form")
      next = saveWallet(
        state.ledger,
        {
          id: fields.id || undefined,
          name: fields.name,
          openingDate: fields.openingDate,
          openingSatang: parseMoney(fields.opening),
          archived:
            state.ledger.wallets.find((w) => w.id === fields.id)?.archived ??
            false,
        },
        state.actor,
      );
    else if (formId === "group-form")
      next = renameGroup(
        state.ledger,
        fields.type,
        fields.old,
        fields.group,
        state.actor,
      );
    else if (formId === "category-form")
      next = saveCategory(
        state.ledger,
        {
          id: fields.id || undefined,
          name: fields.name,
          type: fields.type,
          group: fields.group,
          icon: fields.icon,
          archived:
            state.ledger.categories.find((c) => c.id === fields.id)?.archived ??
            false,
        },
        state.actor,
      );
    else if (formId === "reversal-form")
      next = reverseTransaction(
        state.ledger,
        fields.id,
        fields.date,
        state.actor,
        fields.reason,
      );
    if (next) {
      if (formId === "wallet-form" && !state.ledger.wallets.length) {
        state.filter = {
          start: fields.openingDate,
          end: fields.openingDate > today() ? fields.openingDate : today(),
          walletIds: [],
        };
      }
      if (formId === "category-form") state.manageType = fields.type;
      state.ledger = next;
      state.dirty = true;
      closeDialog();
      const outside =
        fields.date &&
        (fields.date < state.filter.start || fields.date > state.filter.end);
      if (outside) adjustPeriod();
      const notice =
        state.mode === "demo"
          ? "แก้ไขข้อมูลตัวอย่างแล้ว การเปลี่ยนแปลงนี้อยู่ในหน้าทดลองเท่านั้น"
          : "บันทึกร่างแล้ว กด “บันทึกลง Excel” เพื่ออัปเดตไฟล์";
      message(notice + (outside ? " · ปรับช่วงเวลาให้ครอบคลุมรายการแล้ว" : ""));
    }
  } catch (error) {
    let box = editor.querySelector("#dialog-error");
    if (!box) {
      box = document.createElement("p");
      box.id = "dialog-error";
      box.setAttribute("role", "alert");
      form.prepend(box);
    }
    box.hidden = false;
    box.textContent = error.message;
    box.tabIndex = -1;
    box.focus();
  }
});
editor.addEventListener("cancel", () => {
  setTimeout(() => lastFocus?.focus(), 0);
});
window.addEventListener("beforeunload", (event) => {
  if (state.dirty) {
    event.preventDefault();
    event.returnValue = "";
  }
});
changeTheme(themeOnOpen());
adjustPeriod();
render();
