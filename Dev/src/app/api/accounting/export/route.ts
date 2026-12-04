import { accountingCsv } from '@/domain/accounting';
import { loadAccounting } from '@/server/accounting';
import { accountingFilters, accountingRoute } from '@/server/accounting-http';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;
export async function GET(request: Request) {
  return accountingRoute(request, async () => {
    const csv = accountingCsv(await loadAccounting(accountingFilters(request)));
    return new Response(csv, { headers: {
      'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Disposition': 'attachment; filename="accounting-transactions.csv"',
    } });
  });
}
