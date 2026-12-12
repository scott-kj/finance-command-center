import { groupOf, iconOf, ICON_LABELS } from "./category-groups.js";

const MAX = Number.MAX_SAFE_INTEGER;
const TYPES = new Set(["income", "expense", "transfer"]);
const UUID = () => globalThis.crypto.randomUUID();
const clone = (value) => structuredClone(value);
const fail = (message) => {
  throw new Error(message);
};
const object = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

function text(value, label, max = 1000, allowEmpty = false) {
  if (
    typeof value !== "string" ||
    value.length > max ||
    (!allowEmpty && !value.trim()) ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value)
  )
    fail(`${label}ไม่ถูกต้อง`);
  return value.trim();
}
function integer(value, label, positive = false) {
  if (!Number.isSafeInteger(value) || (positive && value <= 0))
    fail(
      `${label}ต้องเป็นจำนวนสตางค์ที่ถูกต้อง${positive ? "และมากกว่าศูนย์" : ""}`,
    );
  return value;
}
function safe(value, label = "ยอดรวม") {
  if (value > BigInt(MAX) || value < -BigInt(MAX))
    fail(`${label}เกินขอบเขตจำนวนเงินที่รองรับ`);
  return Number(value);
}
function add(a, b, label) {
  return safe(BigInt(a) + BigInt(b), label);
}
function date(value, label = "วันที่") {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    fail(`${label}ต้องเป็น YYYY-MM-DD`);
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1900 || year > 9999) fail(`${label}อยู่นอกช่วงปีที่รองรับ`);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  )
    fail(`${label}ไม่มีอยู่จริง`);
  return value;
}
function timestamp(value, label) {
  text(value, label, 40);
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value,
    ) ||
    !Number.isFinite(Date.parse(value))
  )
    fail(`${label}ต้องเป็นเวลา ISO พร้อมเขตเวลา`);
  date(value.slice(0, 10), label);
}
function id(value, label = "รหัส") {
  const clean = text(value, label, 100);
  if (value !== clean || /\s/u.test(clean)) fail(`${label}ต้องไม่มีช่องว่าง`);
  return clean;
}
function unique(rows, label) {
  const map = new Map();
  for (const row of rows) {
    if (!object(row)) fail(`${label}มีแถวที่ไม่ถูกต้อง`);
    id(row.id, `รหัส${label}`);
    if (map.has(row.id)) fail(`รหัส${label}ซ้ำ: ${row.id}`);
    map.set(row.id, row);
  }
  return map;
}
const nameKey = (value) =>
  value.trim().normalize("NFKC").toLocaleLowerCase("th-TH");
function jsonSnapshot(value, label) {
  if (value === null) return;
  if (!object(value)) fail(`${label}ต้องเป็นข้อมูลวัตถุหรือ null`);
  const visit = (item, depth) => {
    if (depth > 20) fail(`${label}ซ้อนกันมากเกินไป`);
    if (item === null || typeof item === "string" || typeof item === "boolean")
      return;
    if (typeof item === "number" && Number.isFinite(item)) return;
    if (Array.isArray(item)) {
      for (const child of item) visit(child, depth + 1);
      return;
    }
    if (object(item)) {
      for (const child of Object.values(item)) visit(child, depth + 1);
      return;
    }
    fail(`${label}มีข้อมูลที่บันทึกเป็น JSON ไม่ได้`);
  };
  visit(value, 0);
}

/** Parse baht exactly; no floating-point conversion is used to create satang. */
export function parseMoney(input) {
  if (typeof input !== "string") fail("กรุณาระบุจำนวนเงินเป็นข้อความ");
  const value = input
    .trim()
    .replace(/[๐-๙]/g, (digit) => String(digit.charCodeAt(0) - 0x0e50));
  const match = /^([+-]?)(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match)
    fail(
      "จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง และคั่นหลักพันให้ถูกต้อง",
    );
  const magnitude =
    BigInt(match[2].replaceAll(",", "")) * 100n +
    BigInt((match[3] ?? "").padEnd(2, "0"));
  return safe(match[1] === "-" ? -magnitude : magnitude, "จำนวนเงิน");
}

/** Exact grouped baht display, including values close to the safe-integer limit. */
export function money(satang) {
  integer(satang, "จำนวนเงิน");
  const amount = BigInt(satang);
  const absolute = amount < 0n ? -amount : amount;
  const whole = (absolute / 100n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${amount < 0n ? "-" : ""}${whole}.${(absolute % 100n).toString().padStart(2, "0")}`;
}

export function emptyLedger() {
  return {
    schemaVersion: 1,
    revision: 0,
    wallets: [],
    categories: [],
    transactions: [],
    changes: [],
  };
}

function movements(transaction) {
  const sign = transaction.reversalOf ? -1 : 1;
  if (transaction.type === "income")
    return [[transaction.walletId, sign * transaction.amountSatang]];
  if (transaction.type === "expense")
    return [[transaction.walletId, -sign * transaction.amountSatang]];
  return [
    [transaction.walletId, -sign * transaction.amountSatang],
    [transaction.toWalletId, sign * transaction.amountSatang],
  ];
}

export function validateLedger(ledger) {
  if (!object(ledger) || ledger.schemaVersion !== 1)
    fail("ไม่รองรับรุ่นโครงสร้างสมุดบัญชีนี้");
  if (!Number.isSafeInteger(ledger.revision) || ledger.revision < 0)
    fail("รุ่นแก้ไขสมุดบัญชีไม่ถูกต้อง");
  for (const key of ["wallets", "categories", "transactions", "changes"])
    if (!Array.isArray(ledger[key])) fail(`ข้อมูล ${key} ต้องเป็นรายการแถว`);
  const wallets = unique(ledger.wallets, "บัญชี");
  const categories = unique(ledger.categories, "หมวดหมู่");
  const transactions = unique(ledger.transactions, "รายการ");
  unique(ledger.changes, "ประวัติ");
  const names = new Set();
  for (const wallet of ledger.wallets) {
    text(wallet.name, "ชื่อบัญชี", 100);
    const key = nameKey(wallet.name);
    if (names.has(key)) fail("มีบัญชีชื่อนี้แล้ว");
    names.add(key);
    date(wallet.openingDate, "วันที่ยอดตั้งต้น");
    integer(wallet.openingSatang, "ยอดตั้งต้น");
    if (typeof wallet.archived !== "boolean")
      fail("กรุณาระบุสถานะบัญชีให้ถูกต้อง");
  }
  names.clear();
  const groups = new Map();
  for (const category of ledger.categories) {
    text(category.name, "ชื่อหมวดหมู่", 100);
    if (!["income", "expense"].includes(category.type))
      fail("ประเภทหมวดหมู่ต้องเป็นรายรับหรือรายจ่าย");
    if (own(category, "group")) text(category.group, "ชื่อหมวดหลัก", 100);
    if (
      own(category, "icon") &&
      (typeof category.icon !== "string" || !own(ICON_LABELS, category.icon))
    )
      fail("กรุณาเลือกไอคอนจากรายการ");
    const group = groupOf(category);
    const groupKey = `${category.type}:${nameKey(group)}`;
    if (groups.has(groupKey) && groups.get(groupKey) !== group)
      fail(
        `ชื่อหมวดหลักสะกดต่างกัน กรุณาใช้ “${groups.get(groupKey)}” ให้ตรงกัน`,
      );
    groups.set(groupKey, group);
    const key = `${category.type}:${nameKey(category.name)}`;
    if (names.has(key)) fail("มีหมวดย่อยชื่อนี้ในรายการประเภทเดียวกันแล้ว");
    names.add(key);
    if (typeof category.archived !== "boolean")
      fail("กรุณาระบุสถานะหมวดย่อยให้ถูกต้อง");
  }
  const reversals = new Set();
  for (const transaction of ledger.transactions) {
    date(transaction.date, "วันที่รายการ");
    if (!TYPES.has(transaction.type)) fail("ประเภทรายการไม่ถูกต้อง");
    integer(transaction.amountSatang, "จำนวนเงินรายการ", true);
    id(transaction.walletId, "รหัสบัญชี");
    const wallet = wallets.get(transaction.walletId);
    if (!wallet) fail("ไม่พบบัญชีที่ระบุ กรุณาตรวจสอบรหัสในชีตกองเงิน");
    if (transaction.date < wallet.openingDate)
      fail(
        "วันที่ทำรายการอยู่ก่อนวันที่ยอดตั้งต้นของบัญชีมีผล กรุณาตรวจสอบยอดยกมาและวันที่อีกครั้ง",
      );
    for (const field of ["toWalletId", "categoryId", "reversalOf"])
      text(transaction[field], field, 100, true);
    text(transaction.description, "รายละเอียดรายการ", 1000);
    text(transaction.reference, "เอกสารอ้างอิง", 200, true);
    text(transaction.sourceKey, "รหัสแหล่งที่มา", 200, true);
    text(transaction.originalCategory, "หมวดหมู่ต้นฉบับ", 200, true);
    text(transaction.createdBy, "ผู้สร้างรายการ", 120);
    text(transaction.updatedBy, "ผู้แก้ไขรายการ", 120);
    timestamp(transaction.createdAt, "เวลาสร้างรายการ");
    timestamp(transaction.updatedAt, "เวลาแก้ไขรายการ");
    if (Date.parse(transaction.updatedAt) < Date.parse(transaction.createdAt))
      fail("เวลาแก้ไขต้องไม่ก่อนเวลาสร้างรายการ");
    if (!Number.isSafeInteger(transaction.revision) || transaction.revision < 1)
      fail("รุ่นแก้ไขรายการต้องเป็นจำนวนเต็มบวก");
    if (transaction.type === "transfer") {
      const target = wallets.get(transaction.toWalletId);
      if (!target || target.id === wallet.id)
        fail("กรุณาเลือกบัญชีปลายทางที่ต่างจากบัญชีต้นทาง");
      if (transaction.date < target.openingDate)
        fail("วันที่โอนอยู่ก่อนวันที่ยอดตั้งต้นของบัญชีปลายทางมีผล");
      if (transaction.categoryId !== "")
        fail("การโอนต้องไม่มีหมวดหมู่รายรับหรือรายจ่าย");
    } else {
      if (transaction.toWalletId !== "")
        fail("กรุณาเว้นช่องบัญชีปลายทางสำหรับรายรับและรายจ่าย");
      const category = categories.get(transaction.categoryId);
      if (!category || category.type !== transaction.type)
        fail("หมวดหมู่ไม่ตรงกับประเภทรายการหรือไม่มีอยู่");
    }
    if (transaction.reversalOf) {
      const original = transactions.get(transaction.reversalOf);
      if (!original || original.id === transaction.id || original.reversalOf)
        fail("กรุณาอ้างอิงรายการเดิมที่ยังไม่ได้ยกเลิก");
      if (reversals.has(original.id))
        fail("รายการต้นฉบับถูกกลับรายการมากกว่าหนึ่งครั้ง");
      reversals.add(original.id);
      if (transaction.date < original.date)
        fail("วันที่กลับรายการต้องไม่ก่อนวันที่ต้นฉบับ");
      for (const key of [
        "type",
        "walletId",
        "toWalletId",
        "amountSatang",
        "categoryId",
        "description",
        "reference",
        "sourceKey",
        "originalCategory",
      ]) {
        if (transaction[key] !== original[key])
          fail("ข้อมูลรายการกลับไม่ตรงกับรายการต้นฉบับ");
      }
    }
  }
  for (const change of ledger.changes) {
    timestamp(change.at, "เวลาประวัติ");
    text(change.actor, "ผู้เปลี่ยนแปลง", 120);
    text(change.action, "การเปลี่ยนแปลง", 100);
    id(change.entityId, "รหัสข้อมูลที่เปลี่ยน");
    text(change.reason, "เหตุผล", 1000, true);
    jsonSnapshot(change.before, "ข้อมูลก่อนแก้ไข");
    jsonSnapshot(change.after, "ข้อมูลหลังแก้ไข");
  }
  // Check balances and report accumulators without relying on floating-point addition.
  const balances = new Map(
    ledger.wallets.map((wallet) => [wallet.id, wallet.openingSatang]),
  );
  safe(
    ledger.wallets.reduce(
      (sum, wallet) => sum + BigInt(wallet.openingSatang),
      0n,
    ),
    "ยอดตั้งต้นรวม",
  );
  let receipts = 0;
  let expenses = 0;
  let transfers = 0;
  const categoryTotals = new Map();
  for (const transaction of [...ledger.transactions].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.reversalOf ? 1 : 0) - (b.reversalOf ? 1 : 0),
  )) {
    for (const [walletId, delta] of movements(transaction))
      balances.set(
        walletId,
        add(balances.get(walletId), delta, "ยอดคงเหลือในบัญชี"),
      );
    if (transaction.type === "transfer")
      transfers = add(
        transfers,
        transaction.amountSatang * (transaction.reversalOf ? -1 : 1),
        "ยอดโอนรวม",
      );
    else {
      const amount =
        transaction.amountSatang * (transaction.reversalOf ? -1 : 1);
      if (transaction.type === "income")
        receipts = add(receipts, amount, "รายรับรวม");
      else expenses = add(expenses, amount, "รายจ่ายรวม");
      categoryTotals.set(
        transaction.categoryId,
        add(
          categoryTotals.get(transaction.categoryId) ?? 0,
          amount,
          "ยอดหมวดหมู่",
        ),
      );
    }
  }
  safe(
    [...balances.values()].reduce((sum, balance) => sum + BigInt(balance), 0n),
    "ยอดคงเหลือรวม",
  );
  return ledger;
}

function begin(ledger, actor) {
  validateLedger(ledger);
  return {
    next: clone(ledger),
    actor: text(actor, "ชื่อผู้บันทึก", 120),
    at: new Date().toISOString(),
  };
}
function recordChange(context, action, entityId, before, after, reason = "") {
  context.next.revision = add(context.next.revision, 1, "รุ่นแก้ไข");
  context.next.changes.push({
    id: UUID(),
    at: context.at,
    actor: context.actor,
    action,
    entityId,
    before: clone(before),
    after: clone(after),
    reason,
  });
}
function finish(context, action, entityId, before, after, reason = "") {
  recordChange(context, action, entityId, before, after, reason);
  validateLedger(context.next);
  return context.next;
}
function requireInput(input) {
  if (!object(input)) fail("ข้อมูลที่กรอกไม่ถูกต้อง");
}
function financialInput(input, existing = {}) {
  requireInput(input);
  const out = {};
  for (const key of [
    "date",
    "type",
    "walletId",
    "toWalletId",
    "amountSatang",
    "categoryId",
    "description",
    "reference",
  ])
    out[key] = own(input, key) ? input[key] : existing[key];
  out.toWalletId ??= "";
  out.categoryId ??= "";
  out.reference ??= "";
  for (const key of [
    "walletId",
    "toWalletId",
    "categoryId",
    "description",
    "reference",
  ])
    if (typeof out[key] === "string") out[key] = out[key].trim();
  return out;
}
function activeTargets(ledger, input) {
  for (const id of [
    input.walletId,
    ...(input.type === "transfer" ? [input.toWalletId] : []),
  ]) {
    if (ledger.wallets.find((wallet) => wallet.id === id)?.archived)
      fail("ไม่สามารถเพิ่มหรือแก้ไขรายการในบัญชีที่เก็บถาวรได้");
  }
  if (
    ledger.categories.find((category) => category.id === input.categoryId)
      ?.archived
  )
    fail("หมวดหมู่ที่เก็บถาวรไม่รับรายการใหม่หรือรายการแก้ไข");
}

export function addTransaction(ledger, input, actor) {
  const context = begin(ledger, actor);
  const fields = financialInput(input);
  activeTargets(ledger, fields);
  const transaction = {
    ...fields,
    id: UUID(),
    revision: 1,
    createdAt: context.at,
    createdBy: context.actor,
    updatedAt: context.at,
    updatedBy: context.actor,
    reversalOf: "",
    sourceKey: "",
    originalCategory: "",
  };
  context.next.transactions.push(transaction);
  return finish(context, "transaction.add", transaction.id, null, transaction);
}

export function editTransaction(ledger, transactionId, input, actor, reason) {
  const context = begin(ledger, actor);
  const index = context.next.transactions.findIndex(
    (row) => row.id === transactionId,
  );
  if (index < 0) fail("ไม่พบรายการที่ต้องการแก้ไข");
  const original = context.next.transactions[index];
  if (
    original.reversalOf ||
    ledger.transactions.some((row) => row.reversalOf === original.id)
  )
    fail("แก้ไขรายการกลับหรือรายการที่กลับแล้วไม่ได้");
  const explanation = text(reason, "เหตุผลการแก้ไข", 1000);
  const fields = financialInput(input, original);
  activeTargets(ledger, fields);
  const updated = {
    ...original,
    ...fields,
    revision: add(original.revision, 1, "รุ่นแก้ไขรายการ"),
    updatedAt: context.at,
    updatedBy: context.actor,
  };
  context.next.transactions[index] = updated;
  return finish(
    context,
    "transaction.edit",
    updated.id,
    original,
    updated,
    explanation,
  );
}

export function reverseTransaction(
  ledger,
  transactionId,
  cancellationDate,
  actor,
  reason,
) {
  const context = begin(ledger, actor);
  const original = ledger.transactions.find((row) => row.id === transactionId);
  if (!original) fail("ไม่พบรายการต้นฉบับ");
  if (
    original.reversalOf ||
    ledger.transactions.some((row) => row.reversalOf === original.id)
  )
    fail("กลับรายการนี้ซ้ำไม่ได้");
  date(cancellationDate, "วันที่ยกเลิก");
  if (cancellationDate < original.date)
    fail("วันที่กลับรายการต้องไม่ก่อนวันที่ต้นฉบับ");
  const explanation = text(reason, "เหตุผลการยกเลิก", 1000);
  const reversal = {
    ...clone(original),
    id: UUID(),
    date: cancellationDate,
    reversalOf: original.id,
    revision: 1,
    createdAt: context.at,
    createdBy: context.actor,
    updatedAt: context.at,
    updatedBy: context.actor,
  };
  context.next.transactions.push(reversal);
  return finish(
    context,
    "transaction.reverse",
    reversal.id,
    null,
    reversal,
    explanation,
  );
}

export function saveWallet(ledger, input, actor) {
  requireInput(input);
  const context = begin(ledger, actor);
  const existing = input.id
    ? ledger.wallets.find((row) => row.id === input.id)
    : undefined;
  if (input.id && !existing) fail("ไม่พบบัญชีที่ต้องการแก้ไข");
  const wallet = {
    id: existing?.id ?? UUID(),
    name: text(input.name ?? existing?.name, "ชื่อบัญชี", 100),
    openingDate: input.openingDate ?? existing?.openingDate,
    openingSatang: input.openingSatang ?? existing?.openingSatang ?? 0,
    archived: input.archived ?? existing?.archived ?? false,
  };
  if (existing)
    context.next.wallets[
      context.next.wallets.findIndex((row) => row.id === existing.id)
    ] = wallet;
  else context.next.wallets.push(wallet);
  return finish(
    context,
    existing ? "wallet.edit" : "wallet.add",
    wallet.id,
    existing ?? null,
    wallet,
  );
}

export function saveCategory(ledger, input, actor) {
  requireInput(input);
  const context = begin(ledger, actor);
  const existing = input.id
    ? ledger.categories.find((row) => row.id === input.id)
    : undefined;
  if (input.id && !existing) fail("ไม่พบหมวดหมู่ที่ต้องการแก้ไข");
  const category = {
    id: existing?.id ?? UUID(),
    name: text(input.name ?? existing?.name, "ชื่อหมวดหมู่", 100),
    type: input.type ?? existing?.type,
    archived: input.archived ?? existing?.archived ?? false,
  };
  // Pin the displayed metadata when editing a legacy leaf. Renaming the leaf
  // alone must not silently move all of its history into another group.
  const sameType = existing && existing.type === category.type;
  if (own(input, "group"))
    category.group = text(input.group, "ชื่อหมวดหลัก", 100);
  else if (sameType) category.group = groupOf(existing);
  if (own(input, "icon")) {
    category.icon = text(input.icon, "ไอคอน", 32);
    if (!own(ICON_LABELS, category.icon)) fail("กรุณาเลือกไอคอนจากรายการ");
  } else if (sameType) category.icon = iconOf(existing);
  if (existing)
    context.next.categories[
      context.next.categories.findIndex((row) => row.id === existing.id)
    ] = category;
  else context.next.categories.push(category);
  return finish(
    context,
    existing ? "category.edit" : "category.add",
    category.id,
    existing ?? null,
    category,
  );
}

/** Rename one type's complete group, including archived members, atomically. */
export function renameGroup(ledger, type, oldGroup, newGroup, actor) {
  const context = begin(ledger, actor);
  if (!["income", "expense"].includes(type)) fail("เลือกหมวดรายรับหรือรายจ่าย");
  const previous = text(oldGroup, "ชื่อหมวดหลักเดิม", 100);
  const next = text(newGroup, "ชื่อหมวดหลักใหม่", 100);
  if (previous === next) fail("ชื่อหมวดหลักใหม่ตรงกับชื่อเดิม");
  const rows = context.next.categories.filter((row) => row.type === type);
  const members = rows.filter((row) => groupOf(row) === previous);
  if (!members.length) fail("ไม่พบหมวดหลักที่ต้องการเปลี่ยนชื่อ");
  if (
    rows.some(
      (row) =>
        groupOf(row) !== previous && nameKey(groupOf(row)) === nameKey(next),
    )
  )
    fail("มีหมวดหลักชื่อนี้แล้ว กรุณาใช้ชื่ออื่น");
  for (const row of members) {
    const before = { ...row };
    row.group = next;
    recordChange(
      context,
      "category.edit",
      row.id,
      before,
      row,
      `เปลี่ยนชื่อหมวดหลักจาก “${previous}” เป็น “${next}”`,
    );
  }
  return validateLedger(context.next);
}

export function summarize(ledger, filter) {
  validateLedger(ledger);
  requireInput(filter);
  const start = date(filter.start, "วันเริ่มต้น");
  const end = date(filter.end, "วันสิ้นสุด");
  if (start > end) fail("วันเริ่มต้นต้องไม่หลังวันสิ้นสุด");
  if (filter.walletIds !== undefined && !Array.isArray(filter.walletIds))
    fail("กรุณาเลือกรหัสบัญชีจากรายการ");
  const selected = new Set(
    filter.walletIds?.length
      ? filter.walletIds
      : ledger.wallets.map((wallet) => wallet.id),
  );
  for (const walletId of selected)
    if (!ledger.wallets.some((wallet) => wallet.id === walletId))
      fail("ไม่พบบัญชีที่เลือก");
  const wallets = ledger.wallets
    .filter((wallet) => selected.has(wallet.id))
    .map((wallet) => {
      if (start < wallet.openingDate)
        fail(
          `ช่วงรายงานเริ่มก่อนฐานประวัติของบัญชี ${wallet.name} กรุณาเลือกวันเริ่มต้นตั้งแต่ ${wallet.openingDate} หรือทบทวนยอดยกมา`,
        );
      return {
        id: wallet.id,
        name: wallet.name,
        opening: wallet.openingSatang,
        income: 0,
        expense: 0,
        transferIn: 0,
        transferOut: 0,
        closing: 0,
      };
    });
  const byWallet = new Map(wallets.map((wallet) => [wallet.id, wallet]));
  const categoryTotals = new Map();
  const included = [];
  for (const transaction of ledger.transactions) {
    if (transaction.date > end) continue;
    if (transaction.date < start) {
      for (const [walletId, amount] of movements(transaction)) {
        const wallet = byWallet.get(walletId);
        if (wallet)
          wallet.opening = add(wallet.opening, amount, "ยอดยกมาต้นงวด");
      }
      continue;
    }
    const source = byWallet.get(transaction.walletId);
    const target = byWallet.get(transaction.toWalletId);
    if (!source && !target) continue;
    included.push(clone(transaction));
    const amount = transaction.amountSatang * (transaction.reversalOf ? -1 : 1);
    if (transaction.type === "transfer") {
      if (source)
        source.transferOut = add(source.transferOut, amount, "ยอดโอนออก");
      if (target)
        target.transferIn = add(target.transferIn, amount, "ยอดโอนเข้า");
    } else if (source) {
      source[transaction.type] = add(
        source[transaction.type],
        amount,
        "ยอดรายรับรายจ่าย",
      );
      categoryTotals.set(
        transaction.categoryId,
        add(
          categoryTotals.get(transaction.categoryId) ?? 0,
          amount,
          "ยอดหมวดหมู่",
        ),
      );
    }
  }
  const summary = {
    opening: 0,
    income: 0,
    expense: 0,
    transferIn: 0,
    transferOut: 0,
    closing: 0,
    net: 0,
    wallets,
    categories: [],
    transactions: included.sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.createdAt.localeCompare(a.createdAt) ||
        a.id.localeCompare(b.id),
    ),
  };
  for (const wallet of wallets) {
    wallet.closing = safe(
      BigInt(wallet.opening) +
        BigInt(wallet.income) -
        BigInt(wallet.expense) +
        BigInt(wallet.transferIn) -
        BigInt(wallet.transferOut),
      "ยอดคงเหลือ",
    );
    for (const field of [
      "opening",
      "income",
      "expense",
      "transferIn",
      "transferOut",
      "closing",
    ])
      summary[field] = add(summary[field], wallet[field], "ยอดรายงานรวม");
  }
  summary.net = add(summary.income, -summary.expense, "รายรับหักรายจ่าย");
  summary.categories = ledger.categories
    .filter((category) => categoryTotals.has(category.id))
    .map((category) => ({
      id: category.id,
      name: category.name,
      type: category.type,
      group: groupOf(category),
      icon: iconOf(category),
      amount: categoryTotals.get(category.id),
    }));
  return summary;
}

/** Demonstration only: invented wallets, categories, actors, and transactions. */
export function demoLedger() {
  let ledger = emptyLedger();
  const actor = "ผู้สาธิต";
  for (const [name, openingSatang] of [
    ["กองทุนตัวอย่าง A", 500_000],
    ["กองทุนตัวอย่าง B", 200_000],
    ["กองทุนตัวอย่าง C", 100_000],
  ])
    ledger = saveWallet(
      ledger,
      { name, openingDate: "2026-12-01", openingSatang },
      actor,
    );
  for (const [name, type] of [
    ["เงินสนับสนุน", "income"],
    ["รับคืนค่าใช้จ่าย", "income"],
    ["อาหารและเครื่องดื่ม", "expense"],
    ["วัสดุสำนักงาน", "expense"],
    ["การเดินทาง", "expense"],
    ["กิจกรรมทีม", "expense"],
  ])
    ledger = saveCategory(ledger, { name, type }, actor);
  const [a, b, c] = ledger.wallets.map((wallet) => wallet.id);
  const category = (name) =>
    ledger.categories.find((row) => row.name === name).id;
  const fixtures = [
    [
      "01",
      "income",
      a,
      "",
      1_200_000,
      "เงินสนับสนุน",
      "เงินสนับสนุนตัวอย่างรอบเดือน",
    ],
    [
      "02",
      "expense",
      a,
      "",
      85_000,
      "อาหารและเครื่องดื่ม",
      "อาหารประชุมตัวอย่าง",
    ],
    ["03", "expense", b, "", 32_500, "วัสดุสำนักงาน", "วัสดุสำนักงานตัวอย่าง"],
    ["04", "transfer", a, b, 150_000, "", "จัดสรรระหว่างกองทุนตัวอย่าง"],
    ["05", "expense", b, "", 45_000, "การเดินทาง", "ค่าเดินทางตัวอย่าง"],
    ["06", "income", c, "", 300_000, "เงินสนับสนุน", "เงินกิจกรรมตัวอย่าง"],
    [
      "07",
      "expense",
      a,
      "",
      26_750,
      "อาหารและเครื่องดื่ม",
      "เครื่องดื่มตัวอย่าง",
    ],
    ["08", "expense", c, "", 65_000, "กิจกรรมทีม", "กิจกรรมทีมตัวอย่าง"],
    ["09", "expense", b, "", 12_900, "วัสดุสำนักงาน", "อุปกรณ์ตัวอย่าง"],
    ["10", "transfer", c, a, 50_000, "", "คืนเงินจัดสรรตัวอย่าง"],
    [
      "11",
      "expense",
      a,
      "",
      39_000,
      "การเดินทาง",
      "ค่าเดินทางเพื่อสาธิตการยกเลิก",
    ],
    ["12", "income", b, "", 18_000, "รับคืนค่าใช้จ่าย", "เงินรับคืนตัวอย่าง"],
    ["15", "expense", c, "", 42_000, "กิจกรรมทีม", "กิจกรรมเพิ่มเติมตัวอย่าง"],
    [
      "20",
      "expense",
      a,
      "",
      74_000,
      "อาหารและเครื่องดื่ม",
      "อาหารทีมตัวอย่างปลายเดือน",
    ],
  ];
  for (const [
    day,
    type,
    walletId,
    toWalletId,
    amountSatang,
    categoryName,
    description,
  ] of fixtures)
    ledger = addTransaction(
      ledger,
      {
        date: `2026-12-${day}`,
        type,
        walletId,
        toWalletId,
        amountSatang,
        categoryId: categoryName ? category(categoryName) : "",
        description,
        reference: "DEMO",
      },
      actor,
    );
  const cancelled = ledger.transactions.find(
    (row) => row.description === "ค่าเดินทางเพื่อสาธิตการยกเลิก",
  );
  return reverseTransaction(
    ledger,
    cancelled.id,
    "2026-12-14",
    actor,
    "ยกเลิกรายการตัวอย่างโดยแสดงผลในวันที่ยกเลิก",
  );
}
