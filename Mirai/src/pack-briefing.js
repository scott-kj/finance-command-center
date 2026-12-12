import { PDFDocument, PageSizes } from "pdf-lib";
import JSZip from "jszip";

// An image-only document gives the same Thai glyphs on the recipient's computer
// as in the preview, without disclosing ledger metadata or requiring a print driver.
export async function packBriefing(blobs, format) {
  if (!blobs.length) throw new Error("ยังไม่มีหน้ารายงานให้ส่งออก");
  if (format === "png") {
    if (blobs.length === 1)
      return { bytes: blobs[0], extension: "png", type: "image/png" };
    const zip = new JSZip();
    for (const [index, blob] of blobs.entries()) {
      zip.file(
        `dashboard-${String(index + 1).padStart(2, "0")}.png`,
        await blob.arrayBuffer(),
      );
    }
    return {
      bytes: await zip.generateAsync({ type: "uint8array" }),
      extension: "zip",
      type: "application/zip",
    };
  }
  if (format !== "pdf") throw new Error("รูปแบบไฟล์ไม่ถูกต้อง");
  const pdf = await PDFDocument.create();
  pdf.setTitle("CIBX Accounting | Executive summary");
  for (const blob of blobs) {
    const img = await pdf.embedPng(await blob.arrayBuffer());
    const page = pdf.addPage(PageSizes.A4);
    const { width, height } = page.getSize();
    const size = img.scaleToFit(width, height);
    page.drawImage(img, {
      x: (width - size.width) / 2,
      y: (height - size.height) / 2,
      ...size,
    });
  }
  return { bytes: await pdf.save(), extension: "pdf", type: "application/pdf" };
}
