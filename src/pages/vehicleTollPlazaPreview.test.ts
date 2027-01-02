import { describe, expect, it } from 'vitest';
import { buildVehicleTollBreakdown } from './vehicleTollBreakdown';

describe('toll plaza references', () => {
  it('preserves saved charges while displaying candidates or different route estimates', () => {
    const previews = [
      {from:'Chennai',to:'Mahabalipuram',reason:'Near road only',estimatedTotal:null,plazas:[{name:'Uthandi',charge:null,note:'Tariff needs verification'}]},
      {from:'Mahabalipuram',to:'Chennai',reason:'Route estimate',estimatedTotal:85,plazas:[{name:'Example plaza',charge:85,note:'Candidate on route'}]},
    ];
    const result = buildVehicleTollBreakdown({tollCharges:128,dayWisePricing:[
      {tollCharges:48,tollBreakupText:['Chennai → Mahabalipuram - ₹ 48.00'],tollPlazaPreviews:[previews[0]]},
      {tollCharges:80,tollBreakupText:['Mahabalipuram → Chennai - ₹ 80.00'],tollPlazaPreviews:[previews[1]]},
    ]});
    expect(result.days[0].plazaPreviews[0].plazas[0].name).toBe('Uthandi');
    expect(result.days[1].plazaPreviews[0].estimatedTotal).toBe(85);
    expect(result.totalPaise).toBe(12800);
    expect(result.dayTotalPaise).toBe(12800);
    expect(result.differencePaise).toBe(0);
  });
});
