import { loadAccounting } from '@/server/accounting';
import { accountingFilters, accountingRoute } from '@/server/accounting-http';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;
export async function GET(request: Request) {
  return accountingRoute(request, () => loadAccounting(accountingFilters(request)));
}
