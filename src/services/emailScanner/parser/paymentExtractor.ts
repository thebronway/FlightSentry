import { resolveLoyaltyProgram } from '../../../utils/loyaltyPrograms';
import { resolvePointsCurrencyLabel } from '../pointsMatcher';

export interface ExtractedPaymentDetails {
  price: number | null;
  currency: string | null;
  isPoints: number;
  taxesAmount: number | null;
  taxesCurrency: string | null;
}

const SYMBOL_TO_CURRENCY: Record<string, string> = {
  $: 'USD',
  '€': 'EUR',
  '£': 'GBP',
  '¥': 'JPY',
};

const PROMO_POINTS_CONTEXT_REGEX =
  /\b(?:earn|earned|earning|bonus|sign\s*up|promo|promotion|offer|up\s*to|win|enter|cardmember|credit\s*card|balance|available|status\s+points?|elite\s+qualifying|eqm)\b/i;

const AWARD_TICKET_INDICATOR_REGEX =
  /\b(?:partner\s+award(?:\s+booking)?\s+fee|award\s+(?:ticket|booking|redemption|flight|itinerary|travel)|redeemed\s+(?:points|miles)|(?:points|miles)\s+(?:(?:have\s+been|were|was)\s+)?redeemed|mileage\s+plan\s+award|atmos\s*(?:™|®)?\s*rewards?\s+(?:award|redemption|points?\s+redeemed)|paid\s+with\s+(?:points|miles))\b/i;

const TAX_OR_AWARD_FEE_LINE_REGEX =
  /\b(?:taxes?\s*(?:,|&|and)?\s*(?:government\s+)?fees?|government\s+taxes?|partner\s+(?:award\s+)?booking\s+fee|award\s+(?:booking\s+)?fee|carrier[- ]imposed\s+fees?|september\s+11(?:th)?\s+security\s+fee)\b/i;

const NAMED_LOYALTY_BRAND_REGEX =
  /\b(atmos(?:\s*(?:™|®))?(?:\s+rewards?)?|mileage\s+plan|aadvantage|mileage\s*plus|true\s*blue|sky\s*miles|rapid\s+rewards|aeroplan|avios|flying\s+blue|miles\s*(?:&|and)\s*more|kris\s*flyer|asia\s+miles|skywards|etihad\s+guest|flying\s+club|life\s*miles|hawaiian\s*miles)\b/i;

function detectLoyaltyProgramInText(
  scope: string,
  configuredPointsCurrencies: string[]
): string | null {
  if (!scope) return null;
  const lowerScope = scope.toLowerCase();
  for (const curr of configuredPointsCurrencies) {
    const trimmed = curr.trim();
    if (trimmed.length >= 4 && lowerScope.includes(trimmed.toLowerCase())) {
      return trimmed;
    }
  }

  const accountClauseMatch = scope.match(
    /\b(?:from|with|using|via)\s+(?:your\s+)?([A-Za-z][A-Za-z0-9&™®\s-]{2,32}?)\s+(?:account|member|membership|program|balance)\b/i
  );
  if (accountClauseMatch) {
    const cleaned = accountClauseMatch[1].replace(/[™®]/g, ' ').replace(/\s+/g, ' ').trim();
    if (resolveLoyaltyProgram(cleaned)) {
      return cleaned;
    }
  }

  const brandMatch = scope.match(NAMED_LOYALTY_BRAND_REGEX);
  if (brandMatch) {
    return brandMatch[1].replace(/[™®]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  return null;
}

function extractNonPromoPointsFromScope(
  scope: string,
  airlineCode: string | null,
  configuredPointsCurrencies: string[]
): { points: number; currency: string; matchIndex: number; matchLength: number } | null {
  // Pattern A: Label before points count (e.g., "Atmos Rewards points redeemed: 22,500", "Points redeemed: 35,000")
  const labeledBeforeRegex =
    /\b(?:([A-Za-z][A-Za-z0-9&-]{0,20}(?:\s+[A-Za-z][A-Za-z0-9&-]{0,20})?)\s+)?(points|miles|pts)\s+(?:redeemed|used|deducted|spent)\s*[:|#-]?\s*([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{3,})\b/gi;
  let m: RegExpExecArray | null;
  while ((m = labeledBeforeRegex.exec(scope)) !== null) {
    const rawPoints = parseInt(m[3].replace(/,/g, ''), 10);
    if (Number.isNaN(rawPoints) || rawPoints <= 0) continue;
    const windowBefore = scope.slice(Math.max(0, m.index - 50), m.index).toLowerCase();
    if (PROMO_POINTS_CONTEXT_REGEX.test(windowBefore)) continue;

    const modifier = (m[1] || '').trim();
    const unit = (m[2] || '').trim();
    const rawLabel = modifier ? `${modifier} ${unit}` : unit;
    const clauseWindow = scope.slice(
      Math.max(0, m.index - 60),
      Math.min(scope.length, m.index + m[0].length + 100)
    );
    const contextualProgram =
      !modifier || !resolveLoyaltyProgram(modifier)
        ? detectLoyaltyProgramInText(clauseWindow, configuredPointsCurrencies) ||
          detectLoyaltyProgramInText(scope, configuredPointsCurrencies)
        : null;
    const detectedLabel = contextualProgram || rawLabel;
    return {
      points: rawPoints,
      currency: resolvePointsCurrencyLabel({
        detectedProgramLabel: detectedLabel,
        airlineCode,
        configuredCurrencies: configuredPointsCurrencies,
      }),
      matchIndex: m.index,
      matchLength: m[0].length,
    };
  }

  // Pattern B: Points count before program/unit (e.g., "22,500 Atmos Rewards points", "40,000 miles", "22500 points have been redeemed from Atmos Rewards")
  const countFirstRegex =
    /\b([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{3,})\s+(?:([A-Za-z][A-Za-z0-9&-]{0,20}(?:\s+[A-Za-z][A-Za-z0-9&-]{0,20})?)\s+)?(points|miles|pts)\b/gi;
  while ((m = countFirstRegex.exec(scope)) !== null) {
    const rawPoints = parseInt(m[1].replace(/,/g, ''), 10);
    if (Number.isNaN(rawPoints) || rawPoints <= 0) continue;

    const windowBefore = scope.slice(Math.max(0, m.index - 55), m.index).toLowerCase();
    const windowAfter = scope
      .slice(m.index + m[0].length, Math.min(scope.length, m.index + m[0].length + 90))
      .toLowerCase();
    const hasRedemptionVerb =
      /\b(?:(?:have\s+been|were|was)\s+)?(?:redeemed|used|deducted|spent|applied)\b/i.test(
        windowAfter
      ) || /\b(?:redeemed|used|deducted|spent)\s*[:#-]?\s*$/i.test(windowBefore);
    if (
      (!hasRedemptionVerb && PROMO_POINTS_CONTEXT_REGEX.test(windowBefore)) ||
      /\b(?:earned|bonus|remaining|balance)\b/i.test(windowAfter)
    ) {
      continue;
    }

    const modifier = (m[2] || '').trim();
    const unit = (m[3] || '').trim();
    const rawLabel = modifier ? `${modifier} ${unit}` : unit;
    const clauseWindow = scope.slice(
      Math.max(0, m.index - 60),
      Math.min(scope.length, m.index + m[0].length + 100)
    );
    const contextualProgram =
      !modifier || !resolveLoyaltyProgram(modifier)
        ? detectLoyaltyProgramInText(clauseWindow, configuredPointsCurrencies) ||
          detectLoyaltyProgramInText(scope, configuredPointsCurrencies)
        : null;
    const detectedLabel = contextualProgram || rawLabel;
    return {
      points: rawPoints,
      currency: resolvePointsCurrencyLabel({
        detectedProgramLabel: detectedLabel,
        airlineCode,
        configuredCurrencies: configuredPointsCurrencies,
      }),
      matchIndex: m.index,
      matchLength: m[0].length,
    };
  }

  return null;
}

export function extractFiatAmount(text: string): {
  amount: number | null;
  currency: string | null;
} {
  const fiatMatch = text.match(
    /(USD|EUR|GBP|CAD|AUD|JPY)?\s*([$€£¥])\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{2})?|[0-9]+(?:\.[0-9]{2})?)\s*(USD|EUR|GBP|CAD|AUD|JPY)?/i
  );
  if (!fiatMatch) return { amount: null, currency: null };

  const rawNum = parseFloat(fiatMatch[3].replace(/,/g, ''));
  if (Number.isNaN(rawNum) || rawNum <= 0) return { amount: null, currency: null };

  const code = (fiatMatch[1] || fiatMatch[4])?.toUpperCase() || null;
  const symbol = fiatMatch[2] || '';
  const currency = code || SYMBOL_TO_CURRENCY[symbol] || null;

  return { amount: rawNum, currency };
}

export function extractPaymentDetails(
  paymentScope: string,
  airlineCode: string | null,
  configuredPointsCurrencies: string[],
  fullTextScope?: string
): ExtractedPaymentDetails {
  // 1a. Explicit Total line with cash taxes followed by points/miles (e.g., "Total paid $108.09 + 40,000 miles" or "Total $5.60 USD 26,400 Points")
  const totalCashPlusPointsMatch = paymentScope.match(
    /\b(?:total\s*(?:paid|fare|price|amount|charge|cost)?|grand\s*total|amount\s*paid)\s*[:|#-]?\s*(USD|EUR|GBP|CAD|AUD|JPY)?\s*([$€£¥])\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{2})?|[0-9]+(?:\.[0-9]{2})?)\s*(USD|EUR|GBP|CAD|AUD|JPY)?[\s|+]{1,12}([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{3,})\s+(?:([A-Za-z][A-Za-z0-9&-]{0,20}(?:\s+[A-Za-z][A-Za-z0-9&-]{0,20})?)\s+)?(points|miles|pts)\b/i
  );
  if (totalCashPlusPointsMatch) {
    const rawTax = parseFloat(totalCashPlusPointsMatch[3].replace(/,/g, ''));
    const rawPoints = parseInt(totalCashPlusPointsMatch[5].replace(/,/g, ''), 10);
    if (!Number.isNaN(rawPoints) && rawPoints > 0) {
      const code = (totalCashPlusPointsMatch[1] || totalCashPlusPointsMatch[4])?.toUpperCase() || null;
      const symbol = totalCashPlusPointsMatch[2] || '';
      const taxCurrency = code || SYMBOL_TO_CURRENCY[symbol] || null;
      const modifier = (totalCashPlusPointsMatch[6] || '').trim();
      const unit = (totalCashPlusPointsMatch[7] || '').trim();
      const detectedLabel = modifier ? `${modifier} ${unit}` : unit;

      const resolvedPointsCurrency = resolvePointsCurrencyLabel({
        detectedProgramLabel: detectedLabel,
        airlineCode,
        configuredCurrencies: configuredPointsCurrencies,
      });

      return {
        price: rawPoints,
        currency: resolvedPointsCurrency,
        isPoints: 1,
        taxesAmount: !Number.isNaN(rawTax) && rawTax > 0 ? rawTax : null,
        taxesCurrency: !Number.isNaN(rawTax) && rawTax > 0 ? taxCurrency : null,
      };
    }
  }

  // 1b. Explicit Total / Redeemed line denominated in points/miles (e.g., "Total: 15,400 TrueBlue points + $5.60")
  const totalPointsMatch = paymentScope.match(
    /\b(?:total\s*(?:paid|fare|price|amount|charge|redeemed|cost)?|grand\s*total|amount\s*paid|points\s*redeemed|miles\s*redeemed)\s*[:|#-]?\s*([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{3,})\s+(?:([A-Za-z][A-Za-z0-9&-]{0,20}(?:\s+[A-Za-z][A-Za-z0-9&-]{0,20})?)\s+)?(points|miles|pts)\b/i
  );
  if (totalPointsMatch) {
    const rawPoints = parseInt(totalPointsMatch[1].replace(/,/g, ''), 10);
    if (!Number.isNaN(rawPoints) && rawPoints > 0) {
      const modifier = (totalPointsMatch[2] || '').trim();
      const unit = (totalPointsMatch[3] || '').trim();
      const detectedLabel = modifier ? `${modifier} ${unit}` : unit;

      const resolvedPointsCurrency = resolvePointsCurrencyLabel({
        detectedProgramLabel: detectedLabel,
        airlineCode,
        configuredCurrencies: configuredPointsCurrencies,
      });

      const matchIdx = totalPointsMatch.index || 0;
      const nearbySlice = paymentScope.slice(
        Math.max(0, matchIdx - 30),
        Math.min(paymentScope.length, matchIdx + totalPointsMatch[0].length + 90)
      );
      const taxes = extractFiatAmount(nearbySlice);

      return {
        price: rawPoints,
        currency: resolvedPointsCurrency,
        isPoints: 1,
        taxesAmount: taxes.amount,
        taxesCurrency: taxes.currency,
      };
    }
  }

  // 2. Check separated points/miles summary lines across paymentScope and fullTextScope
  //    (e.g., Alaska Atmos Rewards / partner award emails where points appear separately from the tax/fee credit card receipt)
  const combinedAuditScope =
    fullTextScope && fullTextScope !== paymentScope
      ? `${paymentScope}\n${fullTextScope}`
      : paymentScope;

  const hasExplicitAwardSignal = AWARD_TICKET_INDICATOR_REGEX.test(combinedAuditScope);
  const hasTaxOrAwardFeeLine = TAX_OR_AWARD_FEE_LINE_REGEX.test(paymentScope);
  const hasZeroBaseFare = /\b(?:base\s+fare|airfare|flight\s+fare)\s*[:|#-]?\s*[$€£¥]?\s*0(?:\.00)?\b/i.test(
    paymentScope
  );

  const explicitFiatTotalMatch = paymentScope.match(
    /\b(?:total\s*(?:paid|fare|price|amount|charges?(?:\s+for\s+air\s+travel)?|cost|charged)?|grand\s*total|amount\s*paid|total)\s*[:|#-]?\s*(USD|EUR|GBP|CAD|AUD|JPY)?\s*([$€£¥])\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{2})?|[0-9]+(?:\.[0-9]{2})?)\s*(USD|EUR|GBP|CAD|AUD|JPY)?\b/i
  );
  const explicitFiatTotal = explicitFiatTotalMatch
    ? (() => {
        const rawNum = parseFloat(explicitFiatTotalMatch[3].replace(/,/g, ''));
        if (Number.isNaN(rawNum) || rawNum <= 0) return null;
        const code = (explicitFiatTotalMatch[1] || explicitFiatTotalMatch[4])?.toUpperCase() || null;
        const symbol = explicitFiatTotalMatch[2] || '';
        return {
          amount: rawNum,
          currency: code || SYMBOL_TO_CURRENCY[symbol] || null,
        };
      })()
    : null;

  const separatedPoints =
    extractNonPromoPointsFromScope(paymentScope, airlineCode, configuredPointsCurrencies) ||
    (fullTextScope && fullTextScope !== paymentScope
      ? extractNonPromoPointsFromScope(fullTextScope, airlineCode, configuredPointsCurrencies)
      : null);

  if (separatedPoints && (hasExplicitAwardSignal || hasTaxOrAwardFeeLine || hasZeroBaseFare || !explicitFiatTotal)) {
    const fallbackTax = explicitFiatTotal || extractFiatAmount(paymentScope);
    return {
      price: separatedPoints.points,
      currency: separatedPoints.currency,
      isPoints: 1,
      taxesAmount: fallbackTax.amount,
      taxesCurrency: fallbackTax.currency,
    };
  }

  // 3. Award ticket clearly indicated (e.g., partner award booking fee + taxes) even when exact points total is omitted:
  //    leave points blank (Price Required) with cash taxes pre-filled instead of misclassifying taxes as cash airfare.
  if (hasExplicitAwardSignal && (hasTaxOrAwardFeeLine || hasZeroBaseFare)) {
    const detectedAwardProgram = detectLoyaltyProgramInText(
      combinedAuditScope,
      configuredPointsCurrencies
    );
    const resolvedPointsCurrency = resolvePointsCurrencyLabel({
      detectedProgramLabel: detectedAwardProgram,
      airlineCode,
      configuredCurrencies: configuredPointsCurrencies,
    });
    const taxCharge = explicitFiatTotal || extractFiatAmount(paymentScope);
    return {
      price: null,
      currency: resolvedPointsCurrency,
      isPoints: 1,
      taxesAmount: taxCharge.amount,
      taxesCurrency: taxCharge.currency,
    };
  }

  // 4. Explicit cash Total / Grand Total / Amount Paid (prevents promotional points banners from overriding cash receipts)
  if (explicitFiatTotal) {
    return {
      price: explicitFiatTotal.amount,
      currency: explicitFiatTotal.currency,
      isPoints: 0,
      taxesAmount: null,
      taxesCurrency: null,
    };
  }

  return {
    price: null,
    currency: null,
    isPoints: 0,
    taxesAmount: null,
    taxesCurrency: null,
  };
}