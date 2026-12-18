import type { ElasticUsageResponse } from '@/services/elasticSmartAddContract';

export function usdFromNano(value: string) {
  const amount = BigInt(value);
  return '$' + (amount / 1_000_000_000n) + '.' + String(amount % 1_000_000_000n).padStart(9, '0').replace(/0+$/, '').padEnd(2, '0');
}

export function forecastElastic(rate: ElasticUsageResponse['rates'][number], placements: number, rankings: number) {
  if (![placements, rankings].every(value => Number.isInteger(value) && value >= 0 && value <= 100)) return null;
  return BigInt(placements) * (4500n * BigInt(rate.input) + 650n * BigInt(rate.output)) +
    BigInt(rankings) * (2500n * BigInt(rate.input) + 350n * BigInt(rate.output));
}
