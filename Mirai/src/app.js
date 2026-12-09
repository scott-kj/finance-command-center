import {
  emptyLedger,
  demoLedger,
  parseMoney,
  money,
  addTransaction,
  editTransaction,
  reverseTransaction,
  saveWallet,
  saveCategory,
  summarize,
} from "./domain.js";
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
  ledger: emptyLedger(),
  summary: null,
  view: "dashboard",
  filter: {
    start: initialDate.slice(0, 7) + "-01",
    end: initialDate,
    walletIds: [],
  },
  search: "",
  mode: "welcome",
  fileName: "",
  actor: "",
  dirty: false,
  busy: false,
  message: "",
};
let session = null;
let lastFocus = null;
const app = document.getElementById("app");
const editor = document.getElementById("editor");
function render() {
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
    throw new Error("กรุณาระบุชื่อผู้บันทึกด้านบนก่อนทำรายการ");
}
function confirmDiscard() {
  return (
    !state.dirty ||
    window.confirm("มีร่างที่ยังไม่ได้บันทึก ต้องการทิ้งร่างนี้หรือไม่?")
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
  editor.showModal();
  updateTypeFields();
  editor.querySelector("input:not([type=hidden]),select,button")?.focus();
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
      state.message = error.message || "ดำเนินการไม่สำเร็จ";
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
    state.mode = "file";
    state.fileName = handle.name;
    state.dirty = false;
    state.message =
      "เปิดไฟล์ในเครื่องแล้ว ก่อนแก้ไขให้ตรวจว่า OneDrive ซิงก์ครบและทีมส่งต่องานแล้ว";
    adjustPeriod();
  });
}
function adjustPeriod() {
  const dates = state.ledger.transactions.map((x) => x.date).sort();
  const starts = state.ledger.wallets.map((x) => x.openingDate).sort();
  if (dates.length) {
    const last = dates.at(-1);
    state.filter = {
      start: last.slice(0, 7) + "-01",
      end: last,
      walletIds: [],
    };
  } else if (starts.length) {
    const first = starts.at(-1);
    state.filter = {
      start: first,
      end: first > today() ? first : today(),
      walletIds: [],
    };
  }
  state.search = "";
}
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
  }
  await busy(async () => {
    await session.save(state.ledger);
    state.dirty = false;
    state.message =
      "บันทึกและตรวจอ่านกลับในเครื่องแล้ว • รอ OneDrive แสดงว่าซิงก์เสร็จก่อนส่งต่องาน";
  });
}
function printReport() {
  if (state.summaryError) throw new Error(state.summaryError);
  document.getElementById("print-report").innerHTML = renderPrintReport(
    state.ledger,
    state.filter,
    { isDemo: state.mode === "demo", isDraft: state.dirty },
  );
  window.print();
}
document.addEventListener("click", async (event) => {
  const nav = event.target.closest("[data-view]");
  if (nav) {
    state.view = nav.dataset.view;
    state.message = "";
    render();
    window.scrollTo({ top: 0, behavior: "instant" });
    return;
  }
  const button = event.target.closest("[data-action]");
  if (!button || button.disabled || state.busy) return;
  const action = button.dataset.action,
    id = button.dataset.id;
  try {
    if (action === "close-dialog") {
      closeDialog();
      return;
    }
    if (action === "demo") {
      if (!confirmDiscard()) return;
      session = null;
      state.ledger = demoLedger();
      state.mode = "demo";
      state.fileName = "ข้อมูลสมมติสำหรับทดลอง";
      state.dirty = false;
      state.actor = "ผู้ทดลอง";
      adjustPeriod();
      message("โหมดทดลอง • รายการทั้งหมดเป็นข้อมูลสมมติ สามารถทดลองแก้ไขได้");
    } else if (action === "open") await openFile();
    else if (action === "new") {
      if (!confirmDiscard()) return;
      session = null;
      state.ledger = emptyLedger();
      state.mode = "file";
      state.fileName = "สมุดบัญชีใหม่";
      state.dirty = true;
      state.view = "wallets";
      state.filter = {
        start: today().slice(0, 7) + "-01",
        end: today(),
        walletIds: [],
      };
      message(
        "เริ่มด้วยการเพิ่มกองเงินและยอดตั้งต้นที่ตรวจสอบแล้ว จากนั้นบันทึกเป็น Excel ใหม่",
      );
    } else if (action === "save") await save();
    else if (action === "reload") {
      if (!session) throw new Error("ยังไม่ได้เลือกไฟล์ Excel");
      if (!confirmDiscard()) return;
      await busy(async () => {
        state.ledger = await session.load();
        state.dirty = false;
        state.message = "โหลดไฟล์ในเครื่องล่าสุดแล้ว";
      });
    } else if (action === "close-file") {
      if (!confirmDiscard()) return;
      session = null;
      state.ledger = emptyLedger();
      state.mode = "welcome";
      state.dirty = false;
      state.fileName = "";
      message("ปิดสมุดบัญชีแล้ว");
    } else if (action === "add-transaction") {
      requireActor();
      if (!state.ledger.wallets.length)
        throw new Error("กรุณาเพิ่มกองเงินก่อนบันทึกรายการ");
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
    } else if (action === "add-category" || action === "edit-category") {
      requireActor();
      openDialog(
        "category",
        state.ledger.categories.find((c) => c.id === id),
      );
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
    if (error.name !== "AbortError") message(error.message);
  }
});
document.addEventListener("input", (event) => {
  if (event.target.id === "actor") {
    state.actor = event.target.value;
  }
  if (event.target.id === "transaction-search") {
    state.search = event.target.value;
    const selection = event.target.selectionStart;
    render();
    const input = document.getElementById("transaction-search");
    input?.focus();
    input?.setSelectionRange(selection, selection);
  }
});
document.addEventListener("change", (event) => {
  if (editor.contains(event.target) && event.target.name === "type")
    updateTypeFields();
});
document.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  const formId = form.getAttribute("id");
  const fields = Object.fromEntries(new FormData(form));
  if (formId === "filter-form") {
    state.filter = {
      start: fields.start,
      end: fields.end,
      walletIds: fields.walletId ? [fields.walletId] : [],
    };
    state.message = "";
    render();
    return;
  }
  if (formId === "month-form") {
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
    else if (formId === "category-form")
      next = saveCategory(
        state.ledger,
        {
          id: fields.id || undefined,
          name: fields.name,
          type: fields.type,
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
      state.ledger = next;
      state.dirty = true;
      closeDialog();
      message("เพิ่มลงร่างแล้ว • กดบันทึก Excel เพื่อเก็บลงไฟล์");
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
render();
