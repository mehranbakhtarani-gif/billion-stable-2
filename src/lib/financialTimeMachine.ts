import {
  Account,
  Cheque,
  Invoice,
  Party,
  Product,
  Voucher,
} from '../types/accounting';
import {
  computeIncomeStatement,
  computeTrialBalance,
} from './accountingEngine';
import { decompressBackupJsonGzip } from './localBackup';
import { safeParseJsonObject } from './localFolderDexieDb';
import { subIrr, sumIrr, toExactIrr } from '../shared/moneyMath';

export interface LedgerMetricsSummary {
  voucherCount: number;
  invoiceCount: number;
  chequeCount: number;
  productCount: number;
  partyCount: number;
  revenueIrr: number;
  netProfitIrr: number;
  cashAndBankIrr: number;
  inventoryValueIrr: number;
}

export interface TimeMachineItemChange {
  kind: 'voucher' | 'invoice' | 'cheque';
  changeType: 'added' | 'removed' | 'modified';
  id: string;
  label: string;
  date: string;
  amountDeltaIrr?: number;
  detail: string;
}

export interface FinancialSnapshotDiffReport {
  snapshotMetrics: LedgerMetricsSummary;
  liveMetrics: LedgerMetricsSummary;
  deltas: {
    voucherCount: number;
    invoiceCount: number;
    chequeCount: number;
    revenueIrr: number;
    netProfitIrr: number;
    cashAndBankIrr: number;
    inventoryValueIrr: number;
  };
  itemChanges: TimeMachineItemChange[];
  totalChangedItems: number;
}

function summarizeLedgerState(data: {
  accounts: Account[];
  vouchers: Voucher[];
  invoices: Invoice[];
  cheques: Cheque[];
  products: Product[];
  parties: Party[];
}): LedgerMetricsSummary {
  const tb = computeTrialBalance(data.accounts, data.vouchers, { includeDrafts: false });
  const inc = computeIncomeStatement(tb);
  const cashAndBankIrr = sumIrr(
    tb
      .filter((r) => r.accountCode.startsWith('101') || r.accountCode.startsWith('102'))
      .map((r) => subIrr(r.balanceDebit, r.balanceCredit))
  );
  const inventoryValueIrr = sumIrr(
    data.products.map((p) =>
      typeof p.inventoryValueIrr === 'number'
        ? toExactIrr(p.inventoryValueIrr)
        : Math.round((Number(p.stock) || 0) * (Number(p.buyPrice) || 0))
    )
  );

  return {
    voucherCount: data.vouchers.length,
    invoiceCount: data.invoices.length,
    chequeCount: data.cheques.length,
    productCount: data.products.length,
    partyCount: data.parties.length,
    revenueIrr: inc.netSales + inc.otherRevenue,
    netProfitIrr: inc.netProfit,
    cashAndBankIrr,
    inventoryValueIrr,
  };
}

export async function parseSnapshotPayload(payloadJson: string): Promise<{
  accounts: Account[];
  vouchers: Voucher[];
  invoices: Invoice[];
  cheques: Cheque[];
  products: Product[];
  parties: Party[];
} | null> {
  try {
    const raw = await decompressBackupJsonGzip(payloadJson);
    const parsed = safeParseJsonObject(raw);
    if (!parsed) return null;
    return {
      accounts: Array.isArray(parsed.accounts) ? (parsed.accounts as Account[]) : [],
      vouchers: Array.isArray(parsed.vouchers) ? (parsed.vouchers as Voucher[]) : [],
      invoices: Array.isArray(parsed.invoices) ? (parsed.invoices as Invoice[]) : [],
      cheques: Array.isArray(parsed.cheques) ? (parsed.cheques as Cheque[]) : [],
      products: Array.isArray(parsed.products) ? (parsed.products as Product[]) : [],
      parties: Array.isArray(parsed.parties) ? (parsed.parties as Party[]) : [],
    };
  } catch {
    return null;
  }
}

export async function computeFinancialSnapshotDiff(params: {
  snapshotPayloadJson: string;
  liveState: {
    accounts: Account[];
    vouchers: Voucher[];
    invoices: Invoice[];
    cheques: Cheque[];
    products: Product[];
    parties: Party[];
  };
}): Promise<FinancialSnapshotDiffReport | null> {
  const snapData = await parseSnapshotPayload(params.snapshotPayloadJson);
  if (!snapData) return null;

  const snapshotMetrics = summarizeLedgerState(snapData);
  const liveMetrics = summarizeLedgerState(params.liveState);

  const itemChanges: TimeMachineItemChange[] = [];

  // 1. Compare Vouchers
  const snapVouchers = new Map(snapData.vouchers.map((v) => [v.id, v]));
  const liveVouchers = new Map(params.liveState.vouchers.map((v) => [v.id, v]));

  for (const lv of params.liveState.vouchers) {
    const sv = snapVouchers.get(lv.id);
    if (!sv) {
      itemChanges.push({
        kind: 'voucher',
        changeType: 'added',
        id: lv.id,
        label: `سند #${lv.voucherNumber} — ${lv.description}`,
        date: lv.date,
        amountDeltaIrr: lv.totalDebit,
        detail: 'پس از این اسنپ‌شات ثبت شده (در صورت بازگشت حذف می‌شود)',
      });
    } else if (
      sv.totalDebit !== lv.totalDebit ||
      sv.status !== lv.status ||
      sv.lines.length !== lv.lines.length ||
      sv.description !== lv.description
    ) {
      itemChanges.push({
        kind: 'voucher',
        changeType: 'modified',
        id: lv.id,
        label: `سند #${lv.voucherNumber} — ${lv.description}`,
        date: lv.date,
        amountDeltaIrr: subIrr(lv.totalDebit, sv.totalDebit),
        detail: `وضعیت یا مبلغ تغییر یافته (${sv.status === 'draft' ? 'موقت' : 'دائم'} ← ${lv.status === 'draft' ? 'موقت' : 'دائم'})`,
      });
    }
  }
  for (const sv of snapData.vouchers) {
    if (!liveVouchers.has(sv.id)) {
      itemChanges.push({
        kind: 'voucher',
        changeType: 'removed',
        id: sv.id,
        label: `سند #${sv.voucherNumber} — ${sv.description}`,
        date: sv.date,
        amountDeltaIrr: -sv.totalDebit,
        detail: 'در وضعیت فعلی حذف شده است (در صورت بازگشت برمی‌گردد)',
      });
    }
  }

  // 2. Compare Invoices
  const snapInvoices = new Map(snapData.invoices.map((i) => [i.id, i]));
  const liveInvoices = new Map(params.liveState.invoices.map((i) => [i.id, i]));

  for (const li of params.liveState.invoices) {
    const si = snapInvoices.get(li.id);
    if (!si) {
      itemChanges.push({
        kind: 'invoice',
        changeType: 'added',
        id: li.id,
        label: `فاکتور ${li.invoiceNumber} — ${li.partyName}`,
        date: li.date,
        amountDeltaIrr: li.grandTotal,
        detail: 'فاکتور جدید پس از این اسنپ‌شات',
      });
    } else if (si.status !== li.status || si.grandTotal !== li.grandTotal || si.creditAmount !== li.creditAmount) {
      itemChanges.push({
        kind: 'invoice',
        changeType: 'modified',
        id: li.id,
        label: `فاکتور ${li.invoiceNumber} — ${li.partyName}`,
        date: li.date,
        amountDeltaIrr: subIrr(li.grandTotal, si.grandTotal),
        detail: `تغییر وضعیت/تسویه (${si.status} ← ${li.status})`,
      });
    }
  }
  for (const si of snapData.invoices) {
    if (!liveInvoices.has(si.id)) {
      itemChanges.push({
        kind: 'invoice',
        changeType: 'removed',
        id: si.id,
        label: `فاکتور ${si.invoiceNumber} — ${si.partyName}`,
        date: si.date,
        amountDeltaIrr: -si.grandTotal,
        detail: 'فاکتور حذف‌شده (با بازگشت بازیابی می‌شود)',
      });
    }
  }

  // 3. Compare Cheques
  const snapCheques = new Map(snapData.cheques.map((c) => [c.id, c]));
  const liveCheques = new Map(params.liveState.cheques.map((c) => [c.id, c]));

  for (const lc of params.liveState.cheques) {
    const sc = snapCheques.get(lc.id);
    if (!sc) {
      itemChanges.push({
        kind: 'cheque',
        changeType: 'added',
        id: lc.id,
        label: `چک صیادی ${lc.sayadiId} — ${lc.partyName}`,
        date: lc.dueDate,
        amountDeltaIrr: lc.amount,
        detail: 'چک جدید ثبت‌شده پس از اسنپ‌شات',
      });
    } else if (sc.status !== lc.status || sc.dueDate !== lc.dueDate) {
      itemChanges.push({
        kind: 'cheque',
        changeType: 'modified',
        id: lc.id,
        label: `چک صیادی ${lc.sayadiId} — ${lc.partyName}`,
        date: lc.dueDate,
        amountDeltaIrr: 0,
        detail: `تغییر وضعیت چک (${sc.status} ← ${lc.status})`,
      });
    }
  }
  for (const sc of snapData.cheques) {
    if (!liveCheques.has(sc.id)) {
      itemChanges.push({
        kind: 'cheque',
        changeType: 'removed',
        id: sc.id,
        label: `چک صیادی ${sc.sayadiId} — ${sc.partyName}`,
        date: sc.dueDate,
        amountDeltaIrr: -sc.amount,
        detail: 'چک حذف‌شده (با بازگشت بازیابی می‌شود)',
      });
    }
  }

  return {
    snapshotMetrics,
    liveMetrics,
    deltas: {
      voucherCount: liveMetrics.voucherCount - snapshotMetrics.voucherCount,
      invoiceCount: liveMetrics.invoiceCount - snapshotMetrics.invoiceCount,
      chequeCount: liveMetrics.chequeCount - snapshotMetrics.chequeCount,
      revenueIrr: subIrr(liveMetrics.revenueIrr, snapshotMetrics.revenueIrr),
      netProfitIrr: subIrr(liveMetrics.netProfitIrr, snapshotMetrics.netProfitIrr),
      cashAndBankIrr: subIrr(liveMetrics.cashAndBankIrr, snapshotMetrics.cashAndBankIrr),
      inventoryValueIrr: subIrr(liveMetrics.inventoryValueIrr, snapshotMetrics.inventoryValueIrr),
    },
    itemChanges: itemChanges.slice(0, 60),
    totalChangedItems: itemChanges.length,
  };
}
