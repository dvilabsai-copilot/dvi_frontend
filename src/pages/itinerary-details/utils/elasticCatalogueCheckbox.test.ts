import { describe, expect, it } from 'vitest';
import { elasticCatalogueCheckbox } from './elasticCatalogueCheckbox';

const saved = { selected: true, newRequest: false, confirmed: true, savedInScope: true,
  keepAll: false, blocked: false, requestable: false, capacity: 0 };
describe('Smart Add confirmed hotspot checkbox', () => {
  it('lets a previously applied hotspot be unchecked even at batch capacity', () => {
    expect(elasticCatalogueCheckbox(saved)).toEqual({ checked: true, disabled: false });
  });
  it('remains unchecked after withdrawing a confirmed request and can be restored', () => {
    expect(elasticCatalogueCheckbox({ ...saved, selected: false })).toEqual({ checked: false, disabled: false });
  });
  it('protects other days, Keep all, and blocked operations', () => {
    expect(elasticCatalogueCheckbox({ ...saved, savedInScope: false }).disabled).toBe(true);
    expect(elasticCatalogueCheckbox({ ...saved, keepAll: true }).disabled).toBe(true);
    expect(elasticCatalogueCheckbox({ ...saved, blocked: true }).disabled).toBe(true);
  });
  it('keeps normal selection capacity and unavailable-place rules', () => {
    const normal = { ...saved, confirmed: false, selected: false, capacity: 1, requestable: true };
    expect(elasticCatalogueCheckbox(normal)).toEqual({ checked: false, disabled: false });
    expect(elasticCatalogueCheckbox({ ...normal, capacity: 0 }).disabled).toBe(true);
    expect(elasticCatalogueCheckbox({ ...normal, requestable: false }).disabled).toBe(true);
    expect(elasticCatalogueCheckbox({ ...normal, selected: true, newRequest: true, capacity: 0 })).toEqual({ checked: true, disabled: false });
    expect(elasticCatalogueCheckbox({ ...normal, selected: true, newRequest: false }).disabled).toBe(true);
  });
});
