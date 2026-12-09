// The picker must be called from a user's click. No file path is inferred or auto-opened.
export const pickerOptions = {
  types: [
    {
      description: "สมุดบัญชี Excel",
      accept: {
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [
          ".xlsx",
        ],
      },
    },
  ],
  excludeAcceptAllOption: true,
};
export async function fingerprint(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}
export class FileSession {
  constructor(handle, read, write) {
    this.handle = handle;
    this.read = read;
    this.write = write;
    this.hash = "";
    this.busy = false;
    this.uncertain = false;
  }
  async load() {
    const file = await this.handle.getFile();
    const bytes = await file.arrayBuffer();
    const ledger = await this.read(bytes);
    this.hash = await fingerprint(bytes);
    this.lastGoodBytes = bytes;
    this.uncertain = false;
    return ledger;
  }
  async save(ledger) {
    if (this.busy) throw new Error("กำลังบันทึก กรุณารอสักครู่");
    if (this.uncertain)
      throw new Error("ยังยืนยันผลบันทึกครั้งก่อนไม่ได้ กรุณาโหลดไฟล์ใหม่ก่อน");
    this.busy = true;
    let writing = false;
    try {
      if (
        this.handle.requestPermission &&
        (await this.handle.requestPermission({ mode: "readwrite" })) !==
          "granted"
      )
        throw new Error("ยังไม่ได้รับอนุญาตให้บันทึกไฟล์");
      const bytes = await this.write(ledger);
      const current = await (await this.handle.getFile()).arrayBuffer();
      if ((await fingerprint(current)) !== this.hash)
        throw new Error(
          "ไฟล์ Excel เปลี่ยนไปหลังจากเปิด กรุณาเก็บสำเนาร่าง แล้วโหลดข้อมูลล่าสุด ห้ามเขียนทับ",
        );
      const expected = await fingerprint(bytes);
      const stream = await this.handle.createWritable({ mode: "exclusive" });
      try {
        // Recheck after acquiring the browser writer. This does not lock other PCs or Excel.
        if (
          (await fingerprint(
            await (await this.handle.getFile()).arrayBuffer(),
          )) !== this.hash
        )
          throw new Error(
            "ไฟล์เปลี่ยนระหว่างเตรียมบันทึก กรุณาเก็บสำเนาร่างและโหลดใหม่",
          );
        writing = true;
        await stream.write(bytes);
        await stream.close();
      } catch (error) {
        try {
          await stream.abort();
        } catch {}
        throw error;
      }
      const actual = await (await this.handle.getFile()).arrayBuffer();
      if ((await fingerprint(actual)) !== expected)
        throw new Error("อ่านกลับแล้วไฟล์ไม่ตรงกับข้อมูลที่ส่งบันทึก");
      await this.read(actual); // Full validation after write.
      this.hash = expected;
      this.lastGoodBytes = actual;
      this.uncertain = false;
    } catch (error) {
      if (writing) {
        this.uncertain = true;
        throw new Error(
          `ยังยืนยันการบันทึกไม่ได้: ${error.message} กรุณาโหลดไฟล์ใหม่เพื่อตรวจสอบ`,
          { cause: error },
        );
      }
      throw error;
    } finally {
      this.busy = false;
    }
  }
}
