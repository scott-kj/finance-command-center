import { AccountingError, commitAccountingImport, previewAccountingImport } from '@/server/accounting';
import { accountingRoute } from '@/server/accounting-http';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;
export async function POST(request: Request) {
  return accountingRoute(request, async () => {
    const limit = 20 * 1024 * 1024;
    if (Number(request.headers.get('content-length') ?? 0) > limit + 100_000) throw new AccountingError('File must be smaller than 20 MB', 413);
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File) || file.size === 0) throw new AccountingError('Choose a CSV, TSV or XLSX file');
    if (file.size > limit) throw new AccountingError('File must be smaller than 20 MB', 413);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mode = form.get('mode') ?? 'preview';
    if (mode === 'preview') return previewAccountingImport(bytes, file.name);
    if (mode !== 'confirm') throw new AccountingError('Unknown import mode');
    const fingerprint = form.get('fingerprint');
    if (typeof fingerprint !== 'string' || !fingerprint) throw new AccountingError('Preview this file before importing');
    return commitAccountingImport(bytes, fingerprint, file.name);
  });
}
