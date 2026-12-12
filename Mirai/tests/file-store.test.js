import { test } from "node:test";
import assert from "node:assert/strict";
import { FileSession } from "../src/file-store.js";
const encoder = new TextEncoder();
function fixture() {
  let bytes = encoder.encode('{"revision":0}');
  let writes = 0;
  const handle = {
    getFile: async () => new Blob([bytes]),
    requestPermission: async () => "granted",
    createWritable: async () => ({
      write: async (b) => {
        bytes = b;
        writes++;
      },
      close: async () => {},
    }),
  };
  return {
    handle,
    set: (b) => (bytes = encoder.encode(b)),
    writes: () => writes,
  };
}
const read = async (b) => JSON.parse(new TextDecoder().decode(b));
const write = async (d) => encoder.encode(JSON.stringify(d));
test("stale local file prevents any overwrite", async () => {
  const f = fixture();
  const s = new FileSession(f.handle, read, write);
  await s.load();
  f.set('{"revision":9}');
  await assert.rejects(s.save({ revision: 1 }), /เปลี่ยนไป/);
  assert.equal(f.writes(), 0);
});
test("save reads back exact bytes and permits next revision", async () => {
  const f = fixture();
  const s = new FileSession(f.handle, read, write);
  await s.load();
  await s.save({ revision: 1 });
  await s.save({ revision: 2 });
  assert.equal(f.writes(), 2);
  assert.equal((await s.load()).revision, 2);
});
test("permission denial preserves data", async () => {
  const f = fixture();
  f.handle.requestPermission = async () => "denied";
  const s = new FileSession(f.handle, read, write);
  await s.load();
  await assert.rejects(s.save({ revision: 1 }), /อนุญาต/);
  assert.equal(f.writes(), 0);
});
test("failed close requires a fresh read before retry", async () => {
  const f = fixture();
  f.handle.createWritable = async () => ({
    write: async () => {},
    close: async () => {
      throw new Error("locked");
    },
    abort: async () => {},
  });
  const s = new FileSession(f.handle, read, write);
  await s.load();
  await assert.rejects(s.save({ revision: 1 }), /ยืนยัน/);
  assert.equal(s.uncertain, true);
  await assert.rejects(s.save({ revision: 1 }), /โหลดไฟล์ใหม่/);
  await s.load();
  assert.equal(s.uncertain, false);
});
test("change while acquiring writer is caught before a write and aborts stream", async () => {
  const f = fixture();
  let aborted = false;
  f.handle.createWritable = async (options) => {
    assert.equal(options.mode, "exclusive");
    f.set('{"revision":7}');
    return {
      write: async () => assert.fail("must not write stale data"),
      close: async () => assert.fail("must not commit"),
      abort: async () => {
        aborted = true;
      },
    };
  };
  const s = new FileSession(f.handle, read, write);
  await s.load();
  await assert.rejects(s.save({ revision: 1 }), /ไฟล์เปลี่ยน/);
  assert.equal(aborted, true);
  assert.equal(s.uncertain, false);
});
