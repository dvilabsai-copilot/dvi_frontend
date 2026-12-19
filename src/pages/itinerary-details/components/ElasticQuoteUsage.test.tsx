import { expect, it } from 'vitest';
import { forecastElastic, usdFromNano } from '../utils/elasticQuoteCost';

it('forecasts the two model rate cards without rounding fractional rupees before summing', () => {
  expect(String(forecastElastic({ model: 'gpt-6-luna', input: 100, read: 10, write: 125, output: 500 }, 1, 1))).toBe('1200000');
  expect(String(forecastElastic({ model: 'gpt-5.6-luna', input: 200, read: 20, write: 250, output: 1200 }, 1, 1))).toBe('2600000');
  expect(usdFromNano('1200000')).toBe('$0.0012');
  expect(usdFromNano('0')).toBe('$0.00');
  expect(forecastElastic({ model: 'gpt-6-luna', input: 100, read: 10, write: 125, output: 500 }, -1, 1)).toBeNull();
});
