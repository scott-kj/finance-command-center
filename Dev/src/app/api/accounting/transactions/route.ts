import { deleteAccountingTransaction, saveAccountingTransaction } from '@/server/accounting';
import { accountingJson, accountingRoute } from '@/server/accounting-http';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;
export async function POST(request: Request) {
  return accountingRoute(request, async () => saveAccountingTransaction(await accountingJson(request)));
}
export async function PATCH(request: Request) {
  return accountingRoute(request, async () => saveAccountingTransaction(await accountingJson(request), true));
}
export async function DELETE(request: Request) {
  return accountingRoute(request, async () => deleteAccountingTransaction((await accountingJson(request)).id));
}
