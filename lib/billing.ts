import { getDatabase } from "./database";

export type BillingSettings = {
  inputCreditsPer1k: number;
  outputCreditsPer1k: number;
  minimumCharge: number;
  updatedAt?: string;
};

export async function getBillingSettings(): Promise<BillingSettings> {
  const row = await getDatabase().prepare(
    `SELECT input_credits_per_1k AS inputCreditsPer1k,
      output_credits_per_1k AS outputCreditsPer1k,
      minimum_charge AS minimumCharge, updated_at AS updatedAt
     FROM billing_settings WHERE id = 'default'`,
  ).first<BillingSettings>();
  return row ?? { inputCreditsPer1k: 6, outputCreditsPer1k: 18, minimumCharge: 1 };
}

export function calculateCredits(inputTokens: number, outputTokens: number, settings: BillingSettings) {
  const metered = Math.ceil(
    (Math.max(0, inputTokens) * settings.inputCreditsPer1k
      + Math.max(0, outputTokens) * settings.outputCreditsPer1k) / 1000,
  );
  return Math.max(settings.minimumCharge, metered);
}
