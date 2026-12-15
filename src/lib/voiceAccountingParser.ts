import { Account, InvoiceType, Party, Product } from '../types/accounting';
import { getTodayShamsi } from '../shared/format';
import { jdnToShamsiDate, shamsiDateToJdn } from '../shared/jalaliCalendar';

export interface VoiceInvoiceDraft {
  kind: 'invoice';
  rawText: string;
  invoiceType: InvoiceType;
  date: string;
  partyId: string;
  partyName: string;
  productId: string;
  productName: string;
  sku: string;
  warehouse: string;
  quantity: number; // in base unit (kg)
  cartonCount?: number;
  kgPerCarton?: number;
  unitPriceIrr: number; // per base unit (kg)
  vatExempt: boolean;
  includeVat: boolean;
  vatRate: number;
  paymentSplit: {
    cashRatio: number;
    bankRatio: number;
    chequeRatio: number;
    creditRatio: number;
    explicitCashIrr?: number;
    explicitBankIrr?: number;
    explicitChequeIrr?: number;
    chequeDays: number;
  };
  warnings: string[];
  confidence: number; // 0..100
}

export interface VoiceVoucherDraft {
  kind: 'voucher';
  rawText: string;
  date: string;
  description: string;
  debitAccountCode: string;
  debitAccountTitle: string;
  creditAccountCode: string;
  creditAccountTitle: string;
  partyId?: string;
  partyName?: string;
  amountIrr: number;
  warnings: string[];
  confidence: number;
}

export type VoiceDictationDraft = VoiceInvoiceDraft | VoiceVoucherDraft;

const PERSIAN_DIGIT_MAP: Record<string, string> = {
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

export function normalizeVoicePersianText(raw: string): string {
  return String(raw || '')
    .replace(/[۰-۹٠-٩]/g, (ch) => PERSIAN_DIGIT_MAP[ch] ?? ch)
    .replace(/[ي]/g, 'ی')
    .replace(/[ك]/g, 'ک')
    .replace(/‌/g, ' ')
    .replace(/[،؛,!؟?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const WORD_NUMBERS: Record<string, number> = {
  صفر: 0,
  یک: 1, یکی: 1, یه: 1,
  دو: 2,
  سه: 3,
  چهار: 4,
  پنج: 5,
  شش: 6, شیش: 6,
  هفت: 7,
  هشت: 8,
  نه: 9,
  ده: 10,
  یازده: 11,
  دوازده: 12,
  سیزده: 13,
  چهارده: 14,
  پانزده: 15, پونزده: 15,
  شانزده: 16, شونزده: 16,
  هفده: 17, هیفده: 17,
  هجده: 18, هیجده: 18,
  نوزده: 19,
  بیست: 20,
  سی: 30,
  چهل: 40,
  پنجاه: 50,
  شصت: 60,
  هفتاد: 70,
  هشتاد: 80,
  نود: 90,
  صد: 100, یکصد: 100,
  دویست: 200,
  سیصد: 300,
  چهارصد: 400,
  پانصد: 500, پونصد: 500,
  ششصد: 600,
  هفتصد: 700,
  هشتصد: 800,
  نهصد: 900,
};

const MULTIPLIER_WORDS: Record<string, number> = {
  هزار: 1_000,
  تومن: 1,
  تومان: 1,
  ریال: 1,
  میلیون: 1_000_000,
  ملیون: 1_000_000,
  میلیارد: 1_000_000_000,
};

/**
 * Parses a Persian phrase snippet containing numbers & multipliers
 * (e.g. "1 میلیون و 800 هزار", "دو و نیم میلیون", "450 هزار", "20") into a number.
 */
export function parsePersianNumberPhrase(phrase: string): number | null {
  const clean = normalizeVoicePersianText(phrase);
  if (!clean) return null;

  // Replace common compound "و نیم" -> +0.5 of current scale
  const tokens = clean.split(' ').filter((t) => t && t !== 'و');
  if (tokens.length === 0) return null;

  let total = 0;
  let current = 0;
  let matchedAny = false;
  let lastMagnitude = 0;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === 'نیم') {
      if (current > 0) {
        current += 0.5;
      } else if (lastMagnitude >= 1000) {
        total += lastMagnitude * 0.5;
      } else {
        current += 0.5;
      }
      matchedAny = true;
      continue;
    }

    const numericMatch = tok.match(/^(\d+(?:[./]\d+)?)$/);
    if (numericMatch) {
      const val = Number(numericMatch[1].replace('/', '.'));
      if (Number.isFinite(val)) {
        current += val;
        matchedAny = true;
        continue;
      }
    }

    if (tok in WORD_NUMBERS) {
      current += WORD_NUMBERS[tok];
      matchedAny = true;
      continue;
    }

    if (tok === 'هزار' || tok === 'میلیون' || tok === 'ملیون' || tok === 'میلیارد') {
      const mult = MULTIPLIER_WORDS[tok];
      const base = current === 0 ? 1 : current;
      total += base * mult;
      lastMagnitude = mult;
      current = 0;
      matchedAny = true;
      continue;
    }

    // Handle shorthand like "1 میلیون و 800" (where 800 means 800 هزار)
    if (matchedAny) break;
  }

  if (!matchedAny) return null;

  // Shorthand support: if total >= 1_000_000 and trailing current in [1..999], e.g. "1 میلیون و 800" => 1,800,000
  if (total >= 1_000_000 && lastMagnitude === 1_000_000 && current > 0 && current < 1000) {
    total += current * 1_000;
    current = 0;
  } else if (total >= 1_000_000_000 && lastMagnitude === 1_000_000_000 && current > 0 && current < 1000) {
    total += current * 1_000_000;
    current = 0;
  }

  return total + current;
}

function stripHonorifics(name: string): string {
  return normalizeVoicePersianText(name)
    .replace(/\b(آقای|خانم|شرکت|فروشگاه|بازرگانی|تولیدی|کارخانه|موسسه|گروه|صنایع)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenOverlapScore(query: string, candidate: string): number {
  const qNorm = stripHonorifics(query);
  const cNorm = stripHonorifics(candidate);
  if (!qNorm || !cNorm) return 0;
  if (qNorm.includes(cNorm) && cNorm.length >= 2) return 100 + cNorm.length;

  const qTokens = qNorm.split(' ').filter((w) => w.length >= 2);
  const cTokens = cNorm.split(' ').filter((w) => w.length >= 2);
  if (cTokens.length === 0) return 0;

  let hits = 0;
  for (const ct of cTokens) {
    if (qTokens.some((qt) => qt === ct || (ct.length >= 3 && qt.includes(ct)))) {
      hits += 1;
    }
  }
  if (hits === 0) return 0;
  return Math.round((hits / cTokens.length) * 90) + hits * 4;
}

function findBestParty(text: string, parties: Party[]): Party | null {
  let best: Party | null = null;
  let bestScore = 0;
  for (const p of parties) {
    const score = tokenOverlapScore(text, p.name);
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return bestScore >= 40 ? best : null;
}

function findBestProduct(text: string, products: Product[]): Product | null {
  let best: Product | null = null;
  let bestScore = 0;
  for (const prod of products) {
    const nameScore = tokenOverlapScore(text, prod.name);
    const skuNorm = normalizeVoicePersianText(prod.sku);
    const skuScore = skuNorm && normalizeVoicePersianText(text).includes(skuNorm) ? 95 : 0;
    const score = Math.max(nameScore, skuScore);
    if (score > bestScore) {
      bestScore = score;
      best = prod;
    }
  }
  return bestScore >= 35 ? best : null;
}

function extractCurrencyAmount(snippet: string, defaultUnit: 'IRR' | 'IRT'): number | null {
  const clean = normalizeVoicePersianText(snippet);
  const isToman = /توم[ان]/.test(clean);
  const isRial = /ریال/.test(clean);
  const val = parsePersianNumberPhrase(clean);
  if (val === null || val <= 0) return null;
  const mult = isToman ? 10 : isRial ? 1 : defaultUnit === 'IRT' ? 10 : 1;
  return Math.round(val * mult);
}

/**
 * Checks whether a spoken/written Persian query looks like an accounting dictation
 * (creating an invoice, proforma, or journal voucher) rather than a general chat question.
 */
export function isVoiceDictationIntent(rawText: string): boolean {
  const q = normalizeVoicePersianText(rawText);
  if (!q) return false;
  const hasInvoiceVerb =
    /(فاکتور|پیش فاکتور|پیش‌فاکتور|فروش به|خرید از|بفروش|بخر)/.test(q) &&
    /(کارتن|عدل|کیلو|کیلوگرم|بسته|میلیون|هزار|توم|ریال|نقد|چک|نسیه|بزن|ثبت|صادر)/.test(q);
  const hasVoucherVerb =
    /(سند|هزینه|پرداخت به|دریافت از|واریز به)/.test(q) &&
    /(میلیون|هزار|توم|ریال|\d{4,})/.test(q);
  return hasInvoiceVerb || hasVoucherVerb;
}

/**
 * Parses a natural Persian dictation into an executable draft Invoice or Voucher.
 */
export function parseVoiceAccountingDictation(params: {
  rawText: string;
  parties: Party[];
  products: Product[];
  accounts: Account[];
  defaultUnit: 'IRR' | 'IRT';
  defaultVatRate?: number;
}): VoiceDictationDraft | null {
  const {
    rawText,
    parties,
    products,
    accounts,
    defaultUnit,
    defaultVatRate = 0.1,
  } = params;

  const q = normalizeVoicePersianText(rawText);
  if (!q) return null;
  const today = getTodayShamsi();

  const looksLikeInvoice =
    /(فاکتور|پیش فاکتور|پیش‌فاکتور|فروش به|خرید از|کارتن|عدل|کیلو|کیلوگرم)/.test(q) ||
    Boolean(findBestProduct(q, products));

  if (looksLikeInvoice) {
    const warnings: string[] = [];
    let invoiceType: InvoiceType = 'sale';
    if (/پیش\s*فاکتور/.test(q)) {
      invoiceType = 'proforma';
    } else if (/برگشت\s*از\s*فروش/.test(q)) {
      invoiceType = 'sale_return';
    } else if (/برگشت\s*از\s*خرید/.test(q)) {
      invoiceType = 'purchase_return';
    } else if (/(فاکتور\s*خرید|خرید\s*از|خرید\s*کالا)/.test(q)) {
      invoiceType = 'purchase';
    }

    const matchedParty = findBestParty(q, parties) || parties[0] || null;
    if (!findBestParty(q, parties)) {
      warnings.push('طرف‌حساب دقیق از متن تشخیص داده نشد؛ اولین طرف‌حساب انتخاب شد (قابل ویرایش).');
    }

    const matchedProduct = findBestProduct(q, products) || products[0] || null;
    if (!findBestProduct(q, products)) {
      warnings.push('نام کالا دقیق مطابقت نداشت؛ اولین کالا انتخاب شد (قابل ویرایش).');
    }

    // Extract quantity + packaging unit
    let cartonCount: number | undefined;
    let quantity = 10;
    const kgPerCarton = matchedProduct?.kgPerCarton && matchedProduct.kgPerCarton > 0
      ? matchedProduct.kgPerCarton
      : 10;

    const cartonMatch = q.match(
      /([\d۰-۹./]+|یک|دو|سه|چهار|پنج|شش|شیش|هفت|هشت|نه|ده|یازده|دوازده|پانزده|بیست|سی|چهل|پنجاه|صد)\s*(?:تا\s*)?(کارتن|عدل|بسته|بست|عدد)/
    );
    const kgMatch = q.match(
      /([\d۰-۹./]+|یک|دو|سه|چهار|پنج|شش|شیش|هفت|هشت|نه|ده|یازده|دوازده|پانزده|بیست|سی|چهل|پنجاه|صد)\s*(?:تا\s*)?(کیلو|کیلوگرم|kg)/
    );

    if (cartonMatch) {
      const parsedCartons = parsePersianNumberPhrase(cartonMatch[1]) ?? 1;
      cartonCount = Math.max(1, Math.round(parsedCartons));
      quantity = Number((cartonCount * kgPerCarton).toFixed(3));
    } else if (kgMatch) {
      const parsedKg = parsePersianNumberPhrase(kgMatch[1]) ?? 1;
      quantity = Math.max(0.1, Number(parsedKg.toFixed(3)));
    } else {
      warnings.push('مقدار دقیق در جمله ذکر نشده بود؛ مقدار پیش‌فرض در نظر گرفته شد.');
    }

    // Extract unit price: "هر کارتن ...", "هر کیلو ...", "کیلویی ...", "فی ..."
    let unitPriceIrr = matchedProduct
      ? invoiceType === 'purchase' || invoiceType === 'purchase_return'
        ? matchedProduct.buyPrice
        : matchedProduct.sellPrice
      : 1_000_000;

    const perCartonPriceMatch = q.match(
      /(?:هر\s*(?:کارتن|عدل|بسته)|کارتنی|عدلی)\s+([^،,]+?(?:میلیارد|میلیون|ملیون|هزار)(?:\s+و\s+[\d۰-۹]+\s*(?:هزار)?)?(?:\s*(?:تومان|تومن|ریال))?)/
    );
    const perKgPriceMatch = q.match(
      /(?:هر\s*(?:کیلو|کیلوگرم)|کیلویی|فی|به\s*نرخ)\s+([^،,]+?(?:میلیارد|میلیون|ملیون|هزار)(?:\s+و\s+[\d۰-۹]+\s*(?:هزار)?)?(?:\s*(?:تومان|تومن|ریال))?)/
    );

    if (perKgPriceMatch) {
      const parsed = extractCurrencyAmount(perKgPriceMatch[1], defaultUnit);
      if (parsed && parsed > 0) unitPriceIrr = parsed;
    } else if (perCartonPriceMatch) {
      const perCartonIrr = extractCurrencyAmount(perCartonPriceMatch[1], defaultUnit);
      if (perCartonIrr && perCartonIrr > 0) {
        unitPriceIrr = Math.round(perCartonIrr / kgPerCarton);
      }
    }

    // Parse payment split
    let cashRatio = 0;
    let bankRatio = 0;
    let chequeRatio = 0;
    let creditRatio = 1;
    let explicitCashIrr: number | undefined;
    let explicitBankIrr: number | undefined;
    let explicitChequeIrr: number | undefined;
    let chequeDays = 30;

    const chequeDaysMatch = q.match(/چک\s*([\d۰-۹]+|ده|بیست|سی|چهل|پنجاه|شصت|نود)\s*روز/);
    if (chequeDaysMatch) {
      const d = parsePersianNumberPhrase(chequeDaysMatch[1]);
      if (d && d > 0 && d <= 365) chequeDays = Math.round(d);
    }

    const halfCash = /(نصفش?|یک\s*دومش?)\s*(?:رو\s*)?(نقد|صندوق)/.test(q);
    const halfBank = /(نصفش?|یک\s*دومش?)\s*(?:رو\s*)?(بانک|کارت|کارتخوان|شاپرک|واریز)/.test(q);
    const restCheque = /(بقیه\s*(?:اش|ش)?|ما\s*بقی|باقیمانده)\s*(?:رو\s*)?چک/.test(q);
    const restCredit = /(بقیه\s*(?:اش|ش)?|ما\s*بقی|باقیمانده)\s*(?:رو\s*)?نسیه/.test(q);

    const explicitCashMatch = q.match(
      /([\d۰-۹]+\s*(?:میلیارد|میلیون|ملیون|هزار)(?:\s+و\s+[\d۰-۹]+\s*(?:هزار)?)?(?:\s*(?:تومان|تومن|ریال))?)\s*(?:ش|اش|رو)?\s*(?:نقد|صندوق)/
    );
    const explicitBankMatch = q.match(
      /([\d۰-۹]+\s*(?:میلیارد|میلیون|ملیون|هزار)(?:\s+و\s+[\d۰-۹]+\s*(?:هزار)?)?(?:\s*(?:تومان|تومن|ریال))?)\s*(?:ش|اش|رو)?\s*(?:بانک|کارت|کارتخوان|واریز)/
    );
    const explicitChequeMatch = q.match(
      /([\d۰-۹]+\s*(?:میلیارد|میلیون|ملیون|هزار)(?:\s+و\s+[\d۰-۹]+\s*(?:هزار)?)?(?:\s*(?:تومان|تومن|ریال))?)\s*(?:ش|اش|رو)?\s*چک/
    );

    if (halfCash || halfBank) {
      cashRatio = halfCash ? 0.5 : 0;
      bankRatio = halfBank ? 0.5 : 0;
      if (restCheque || (!restCredit && /چک/.test(q))) {
        chequeRatio = 0.5;
        creditRatio = 0;
      } else {
        creditRatio = 0.5;
      }
    } else if (explicitCashMatch || explicitBankMatch || explicitChequeMatch) {
      explicitCashIrr = explicitCashMatch ? extractCurrencyAmount(explicitCashMatch[1], defaultUnit) ?? undefined : undefined;
      explicitBankIrr = explicitBankMatch ? extractCurrencyAmount(explicitBankMatch[1], defaultUnit) ?? undefined : undefined;
      explicitChequeIrr = explicitChequeMatch ? extractCurrencyAmount(explicitChequeMatch[1], defaultUnit) ?? undefined : undefined;
      cashRatio = 0;
      bankRatio = 0;
      chequeRatio = 0;
      creditRatio = 0;
    } else if (/تماما?\s*نقد|کاملا?\s*نقد|نقدی/.test(q) && !/نسیه|چک/.test(q)) {
      cashRatio = 1;
      creditRatio = 0;
    } else if (/(کارتخوان|کارت|شاپرک|واریز\s*بانکی|بانکی)/.test(q) && !/نسیه|چک/.test(q)) {
      bankRatio = 1;
      creditRatio = 0;
    } else if (/چک/.test(q) && !/نسیه/.test(q)) {
      chequeRatio = 1;
      creditRatio = 0;
    }

    const vatExempt = matchedProduct?.vatExempt ?? false;
    const includeVat = invoiceType !== 'proforma' && !vatExempt && !/بدون\s*مالیات/.test(q);

    if (!matchedParty || !matchedProduct) return null;

    let confidence = 65;
    if (findBestParty(q, parties)) confidence += 15;
    if (findBestProduct(q, products)) confidence += 15;
    if (cartonMatch || kgMatch) confidence += 5;

    return {
      kind: 'invoice',
      rawText,
      invoiceType,
      date: today,
      partyId: matchedParty.id,
      partyName: matchedParty.name,
      productId: matchedProduct.id,
      productName: matchedProduct.name,
      sku: matchedProduct.sku,
      warehouse: matchedProduct.warehouse,
      quantity,
      cartonCount,
      kgPerCarton: cartonCount ? kgPerCarton : matchedProduct.kgPerCarton,
      unitPriceIrr,
      vatExempt,
      includeVat,
      vatRate: defaultVatRate,
      paymentSplit: {
        cashRatio,
        bankRatio,
        chequeRatio,
        creditRatio,
        explicitCashIrr,
        explicitBankIrr,
        explicitChequeIrr,
        chequeDays,
      },
      warnings,
      confidence: Math.min(99, confidence),
    };
  }

  // Fallback: Journal Voucher Dictation
  const warnings: string[] = [];
  const amountMatch = q.match(
    /([\d۰-۹]+\s*(?:میلیارد|میلیون|ملیون|هزار)(?:\s+و\s+[\d۰-۹]+\s*(?:هزار)?)?(?:\s*(?:تومان|تومن|ریال))?)/
  );
  const amountIrr = amountMatch ? extractCurrencyAmount(amountMatch[1], defaultUnit) ?? 0 : 0;
  if (amountIrr <= 0) return null;

  const postableAccounts = accounts.filter(
    (a) => a.level !== 'group' && a.level !== 'kol' && a.active !== false
  );
  const cashAcc =
    postableAccounts.find((a) => a.code === '10101') ||
    postableAccounts.find((a) => a.title.includes('صندوق')) ||
    postableAccounts[0];
  const bankAcc =
    postableAccounts.find((a) => a.code === '10201') ||
    postableAccounts.find((a) => a.title.includes('بانک')) ||
    cashAcc;
  const party = findBestParty(q, parties);

  const isBankSource = /(بانک|کارت|شاپرک|انتقال|حواله|ساتنا|پایا)/.test(q);
  const sourceAcc = isBankSource ? bankAcc : cashAcc;

  let debitAcc = postableAccounts.find((a) => a.category === 'expense') || cashAcc;
  let creditAcc = sourceAcc;

  if (/دریافت|واریز\s*از/.test(q) && party) {
    debitAcc = sourceAcc;
    creditAcc =
      postableAccounts.find((a) => a.code === party.accountCode) ||
      postableAccounts.find((a) => a.code === '10301') ||
      creditAcc;
  } else if (/پرداخت/.test(q) && party) {
    debitAcc =
      postableAccounts.find((a) => a.code === party.accountCode) ||
      postableAccounts.find((a) => a.code === '20101') ||
      debitAcc;
    creditAcc = sourceAcc;
  } else {
    // Match expense or target account by keyword
    const expenseMatch = postableAccounts.find(
      (a) => a.category === 'expense' && tokenOverlapScore(q, a.title) >= 35
    );
    if (expenseMatch) {
      debitAcc = expenseMatch;
    } else if (/اجاره/.test(q)) {
      debitAcc = postableAccounts.find((a) => a.title.includes('اجاره')) || debitAcc;
    } else if (/حمل|کرایه|باربری/.test(q)) {
      debitAcc = postableAccounts.find((a) => a.title.includes('حمل')) || debitAcc;
    } else if (/کارمزد/.test(q)) {
      debitAcc = postableAccounts.find((a) => a.code === '80901' || a.title.includes('کارمزد')) || debitAcc;
    } else if (/حقوق|دستمزد/.test(q)) {
      debitAcc = postableAccounts.find((a) => a.title.includes('حقوق')) || debitAcc;
    } else {
      warnings.push('سرفصل هزینه دقیق در کدینگ یافت نشد؛ سرفصل پیشنهادی انتخاب گردید.');
    }
  }

  return {
    kind: 'voucher',
    rawText,
    date: today,
    description: `ثبت صوتی: ${rawText.slice(0, 120)}`,
    debitAccountCode: debitAcc.code,
    debitAccountTitle: debitAcc.title,
    creditAccountCode: creditAcc.code,
    creditAccountTitle: creditAcc.title,
    partyId: party?.id,
    partyName: party?.name,
    amountIrr,
    warnings,
    confidence: party || warnings.length === 0 ? 88 : 74,
  };
}

export function computeChequeDueDateFromDays(baseDateShamsi: string, days: number): string {
  const safeDays = Math.max(1, Math.min(365, Math.round(days)));
  const jdn = shamsiDateToJdn(baseDateShamsi);
  if (jdn <= 0) return baseDateShamsi;
  return jdnToShamsiDate(jdn + safeDays);
}
