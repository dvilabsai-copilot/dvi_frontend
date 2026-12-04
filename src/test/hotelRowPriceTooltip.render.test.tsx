import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HotelRowPriceTooltip } from '@/pages/hotel-list/HotelRowPriceTooltip';

const openTooltip = () => fireEvent.mouseEnter(screen.getByLabelText('Show hotel price breakdown'), { clientX: 100, clientY: 100 });

describe('saved VSR meals by room group', () => {
  const batch = (roomCount: number, roomType: string, mealPlan: string, children: number) => ({
    roomCount, roomType, mealPlan,
    occupancies: Array.from({ length: roomCount }, (_, index) => ({ adults: 2, children: index === 0 ? children : 0 })),
  });
  const cpStay = {
    schemaVersion: 1, provider: 'tbo', roomCount: 9, mealPlan: 'CP',
    batches: [batch(6, 'Standard Rooms', 'CP', 2), batch(3, 'Standard Rooms', 'CP', 0)],
  };

  it('explains the mixed supplier meal plan using the saved occupancies and nightly supplement', () => {
    const mixedStay = {
      ...cpStay,
      mealPlan: 'EP',
      batches: [batch(6, 'Standard Rooms', 'EP', 2), batch(3, 'Classic Room', 'CP', 0)],
      dviMealSupplement: { mealPlan: 'CP', breakfastRate: 400, breakfastPerNight: 5600, dinnerRate: 0, dinnerPerNight: 0 },
    };
    render(<HotelRowPriceTooltip hotel={{
      provider: 'tbo', mealPlan: 'CP', selectedPriceSnapshot: JSON.stringify({ tboMultiBatchStay: mixedStay }),
    } as any} grandTotal={27782.46} roomCount={9}>Price</HotelRowPriceTooltip>);
    openTooltip();

    const meals = within(screen.getByLabelText('VSR meal breakdown by room group'));
    const [first, second] = meals.getAllByRole('listitem');
    expect(first).toHaveTextContent('6 × Standard Rooms · 14 guests');
    expect(first).toHaveTextContent('Room only · Breakfast added by DVI');
    expect(second).toHaveTextContent('3 × Classic Room · 6 guests');
    expect(second).toHaveTextContent('Breakfast included by VSR');
    expect(meals.getByText('DVI breakfast / night').parentElement).toHaveTextContent('14 guests × ₹ 400.00 = ₹ 5,600.00');
    expect(meals.getByText('CP · Breakfast for 20 guests')).toBeVisible();
    expect(screen.getByText('Grand Total').parentElement).toHaveTextContent('27,782.46');
  });

  it('identifies both breakfast-inclusive batches and shows zero extra breakfast', () => {
    render(<HotelRowPriceTooltip hotel={{
      provider: 'vsr', selected_price_snapshot: JSON.stringify({ tboMultiBatchStay: cpStay }),
    } as any} grandTotal={24016.97} roomCount={9}>Price</HotelRowPriceTooltip>);
    openTooltip();
    const meals = within(screen.getByLabelText('VSR meal breakdown by room group'));
    expect(meals.getAllByText('Breakfast included by VSR')).toHaveLength(2);
    expect(meals.getByText('DVI breakfast / night').parentElement).toHaveTextContent('₹ 0.00');
  });

  it('shows the proposed MAP dinner for all guests using the proposed supplier groups', () => {
    const proposed = {
      ...cpStay,
      batches: [batch(6, 'Superior Rooms', 'CP', 2), batch(3, 'Classic Rooms', 'CP', 0)],
      dviMealSupplement: { mealPlan: 'MAP', breakfastRate: 0, breakfastPerNight: 0, dinnerRate: 900, dinnerPerNight: 18000 },
    };
    render(<HotelRowPriceTooltip hotel={{
      provider: 'tbo', selectedPriceSnapshot: {
        tboMultiBatchStay: cpStay,
        pendingAvailabilityChange: { option: { tboMultiBatchStay: proposed } },
      },
    } as any} grandTotal={42016.97} roomCount={9}>Price</HotelRowPriceTooltip>);
    openTooltip();
    const meals = within(screen.getByLabelText('VSR meal breakdown by room group'));
    expect(meals.getByText('Proposed VSR meals by room group')).toBeVisible();
    expect(meals.getByText('6 × Superior Rooms · 14 guests')).toBeVisible();
    expect(meals.getAllByText('Breakfast included by VSR · Dinner added by DVI')).toHaveLength(2);
    expect(meals.getByText('DVI dinner / night').parentElement).toHaveTextContent('20 guests × ₹ 900.00 = ₹ 18,000.00');
    expect(meals.getByText('DVI breakfast / night').parentElement).toHaveTextContent('₹ 0.00');
  });

  it('leaves the regular price view available for an older snapshot without group occupancies', () => {
    const oldStay = { ...cpStay, batches: [{ roomCount: 6, roomType: 'Standard Rooms', mealPlan: 'CP' }, cpStay.batches[1]] };
    render(<HotelRowPriceTooltip hotel={{
      provider: 'tbo', selectedPriceSnapshot: { tboMultiBatchStay: oldStay },
    } as any} grandTotal={24016.97} roomCount={9}>Price</HotelRowPriceTooltip>);
    openTooltip();
    expect(screen.queryByLabelText('VSR meal breakdown by room group')).toBeNull();
    expect(screen.getByText('Grand Total').parentElement).toHaveTextContent('24,016.97');
  });
});

describe('VSR mixed occupancy room allocations', () => {
  it.each([
    { name: 'mixed occupancies with equal supplier day rates', adults: [3, 3, 2, 2], rates: [5279.45, 5279.45, 5279.45, 5279.45], explain: true },
    { name: 'identical occupancies', adults: [2, 2], rates: [5279.45, 5279.45], explain: false },
    { name: 'different supplier day rates', adults: [3, 2], rates: [6000, 4000], explain: false },
    { name: 'a zero-priced room', adults: [3, 2], rates: [6000, 0], explain: false },
    { name: 'one room', adults: [3], rates: [5279.45], explain: false },
  ])('explains allocations only for $name', ({ adults, rates, explain }) => {
    const total = rates.reduce((sum, rate) => sum + rate, 0);
    render(<HotelRowPriceTooltip
      hotel={{ provider: 'tbo', totalRoomCost: total, totalHotelCost: total,
        tboRoomNightBreakdown: rates.map((rate, index) => ({
          date: '2026-11-15', roomNumber: index + 1, adults: adults[index], children: 0,
          childrenAges: [], allInAmount: rate, nightTotal: total,
        })),
      } as any}
      grandTotal={total} roomCount={rates.length} routeDate="2026-11-15"
    >Price</HotelRowPriceTooltip>);
    openTooltip();
    expect(Boolean(screen.queryByText('Combined quote · room allocations'))).toBe(explain);
    adults.forEach((count, index) => expect(screen.getByText(`Room ${index + 1} · ${count} adults`)).toBeInTheDocument());
    expect(screen.getByText('Total').parentElement).toHaveTextContent(total.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  });

  it.each([
    { name: 'a selected subtotal', selectedSubtotal: 11183.80 },
    { name: 'only the selected payable', selectedSubtotal: undefined },
  ])('uses $name when a saved supplier breakdown conflicts with the selected rate', ({ selectedSubtotal }) => {
    const hotel = {
      provider: 'tbo',
      totalRoomCost: 16033.21,
      hotelMarginBaseAmount: selectedSubtotal,
      hotelMarginPercentage: 10,
      hotelMarginAmount: 1118.38,
      selectedPriceSnapshot: JSON.stringify({
        tboRoomNightBreakdown: [
          { date: '2026-12-18', roomNumber: 1, adults: 2, allInAmount: 16033.21, nightTotal: 16033.21 },
          { date: '2026-12-19', roomNumber: 1, adults: 2, allInAmount: 11183.80, nightTotal: 11183.80 },
        ],
      }),
    };
    render(<HotelRowPriceTooltip hotel={hotel as any} grandTotal={12302.18} roomCount={1} routeDate="2026-12-18">Price</HotelRowPriceTooltip>);
    openTooltip();
    expect(screen.queryByText('Room 1 · 2 adults')).toBeNull();
    expect(screen.queryByText(/16,033\.21/)).toBeNull();
    expect(screen.getByText('Grand Total').parentElement).toHaveTextContent('₹ 12,302.18');
    if (selectedSubtotal !== undefined) {
      expect(screen.getByText('Room Cost').parentElement).toHaveTextContent('1 × ₹ 11,183.80 = ₹ 11,183.80');
      expect(screen.getByText('Total').parentElement).toHaveTextContent('₹ 11,183.80');
      expect(screen.getByText('Hotel Margin (10%)').parentElement).toHaveTextContent('₹ 1,118.38');
    } else {
      expect(screen.queryByText('Total')).toBeNull();
      expect(screen.queryByText('Hotel Margin (10%)')).toBeNull();
    }
  });
});

describe('HotelRowPriceTooltip', () => {
  it('shows EP-to-CP fallback supplements by room and reconciles the payable total', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        provider: 'tbo',
        mealPlanCode: 'CP',
        routeDate: '2026-11-20',
        tboMapFallbackApplied: true,
        tboMapFallbackTargetMealPlan: 'CP',
        tboMapFallbackBreakfastRate: 400,
        hotelMarginPercentage: 5,
        hotelMarginAmount: 350,
        hotelMarginBaseAmount: 7000,
        totalHotelCost: 7350,
        tboRoomNightBreakdown: [
          { date: '2026-11-20', roomNumber: 1, adults: 2, children: 1, allInAmount: 2500, fallbackBreakfastAmount: 1200, payableAmount: 3700 },
          { date: '2026-11-20', roomNumber: 2, adults: 2, children: 0, allInAmount: 2500, fallbackBreakfastAmount: 800, payableAmount: 3300 },
        ],
      } as any}
      grandTotal={7350}
      roomCount={2}
      hotelMarginPercentage={5}
      routeDate="2026-11-20"
    >₹ 7,350.00</HotelRowPriceTooltip>);

    openTooltip();
    expect(screen.getByText(/Room 1 · 2 adults \+ 1 child/)).toBeInTheDocument();
    expect(screen.getAllByText('Breakfast')).toHaveLength(2);
    expect(screen.getByText('3 × ₹ 400.00 = ₹ 1,200.00')).toBeInTheDocument();
    expect(screen.getByText('2 × ₹ 400.00 = ₹ 800.00')).toBeInTheDocument();
    expect(screen.getByText(/Room 2 · 2 adults/)).toBeInTheDocument();
    expect(screen.getByText('Total').parentElement).toHaveTextContent('₹ 7,000.00');
    expect(screen.getByText('Hotel Margin (5%)').parentElement).toHaveTextContent('₹ 350.00');
    expect(screen.getByText('Grand Total').parentElement).toHaveTextContent('₹ 7,350.00');
  });

  it('shows VSR aggregate room cost as a per-room equation', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        provider: 'tbo',
        totalRoomCost: 12667.18,
        roomRate: 12667.18,
        hotelMarginPercentage: 10,
        hotelMarginAmount: 1266.72,
        hotelMarginBaseAmount: 12667.18,
        totalHotelCost: 13933.90,
      } as any}
      grandTotal={13933.90}
      roomCount={2}
    >₹ 6,966.95</HotelRowPriceTooltip>);

    openTooltip();
    expect(screen.getByText('Room Cost').parentElement).toHaveTextContent('2 × ₹ 6,333.59 = ₹ 12,667.18');
    expect(screen.getByText('Hotel Margin (10%)').parentElement).toHaveTextContent('₹ 1,266.72');
    expect(screen.getByText('Grand Total').parentElement).toHaveTextContent('₹ 13,933.90');
  });

  it('hides occupancy supplement rows for VSR even when the API provides them', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        provider: 'tbo',
        totalRoomCost: 12667.18,
        roomRate: 12667.18,
        extraBedCount: 1,
        extraBedRate: 1000,
        totalExtraBedCost: 1000,
        childWithBedCount: 1,
        childWithBedRate: 1200,
        totalChildWithBedCost: 1200,
        childWithoutBedCount: 1,
        childWithoutBedRate: 800,
        totalChildWithoutBedCost: 800,
        totalHotelCost: 15667.18,
      } as any}
      grandTotal={15667.18}
      roomCount={2}
    >â‚¹ 7,833.59</HotelRowPriceTooltip>);

    openTooltip();
    expect(screen.queryByText('Extra Bed Cost')).not.toBeInTheDocument();
    expect(screen.queryByText('With Bed Cost')).not.toBeInTheDocument();
    expect(screen.queryByText('Without Bed Cost')).not.toBeInTheDocument();
    expect(screen.getByText('Grand Total').parentElement).toHaveTextContent('15,667.18');
  });

  it('hides zero-value occupancy rows for VSR', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        provider: 'tbo',
        providerDisplayName: 'VSR',
        totalRoomCost: 28093.56,
        roomRate: 14046.78,
        extraBedCount: 1,
        extraBedRate: 0,
        totalExtraBedCost: 0,
        childWithoutBedCount: 1,
        childWithoutBedRate: 0,
        totalChildWithoutBedCost: 0,
        totalHotelCost: 39493.56,
      } as any}
      grandTotal={39493.56}
      roomCount={2}
    >₹ 39,493.56</HotelRowPriceTooltip>);

    openTooltip();
    expect(screen.queryByText('Extra Bed Cost')).not.toBeInTheDocument();
    expect(screen.queryByText('Without Bed Cost')).not.toBeInTheDocument();
    expect(screen.getByText('Room Cost').parentElement).toHaveTextContent('2 × ₹ 14,046.78 = ₹ 28,093.56');
  });

  it('renders the API-provided breakdown without recalculating it', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        provider: 'axisrooms',
        startingFromBaseAmount: 7000,
        selectedTotalPrice: 9999,
        noOfRooms: 2,
        totalRoomCost: 6000,
        roomRate: 3000,
        extraBedCount: 1,
        extraBedRate: 1000,
        totalExtraBedCost: 1000,
        hotelMarginPercentage: 10,
        hotelMarginAmount: 700,
        hotelMarginBaseAmount: 7000,
        totalHotelCost: 7700,
        selectedPriceSnapshot: { basePricePerNight: 7000, totalPrice: 9999 },
      } as any}
      grandTotal={7700}
      roomCount={2}
      extraBedCount={0}
    >₹ 7,700.00</HotelRowPriceTooltip>);

    openTooltip();
    expect(screen.getByText('Room Cost').parentElement).toHaveTextContent('2 × ₹ 3,000.00 = ₹ 6,000.00');
    expect(screen.getByText('Extra Bed Cost').parentElement).toHaveTextContent('1 × ₹ 1,000.00 = ₹ 1,000.00');
    expect(screen.getByText('Total').parentElement).toHaveTextContent('₹ 7,000.00');
    expect(screen.getByText('Hotel Margin (10%)').parentElement).toHaveTextContent('₹ 700.00');
    expect(screen.getByText('Grand Total').parentElement).toHaveTextContent('₹ 7,700.00');
  });

  it('derives the displayed unit rate from the aggregate for manual rows', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        provider: 'offline',
        totalRoomCost: 17700,
        roomRate: 17700,
        totalHotelCost: 18762,
        hotelMarginAmount: 1062,
      } as any}
      grandTotal={18762}
      roomCount={3}
    >₹ 18,762.00</HotelRowPriceTooltip>);

    openTooltip();
    expect(screen.getByText('Room Cost').parentElement).toHaveTextContent('3 × ₹ 5,900.00 = ₹ 17,700.00');
  });

  it('does not invent supplement or margin lines when the API omits them', () => {
    render(<HotelRowPriceTooltip
      hotel={{ provider: 'offline', totalRoomCost: 5000, roomRate: 5000, totalHotelCost: 5000 } as any}
      grandTotal={5000}
      roomCount={1}
      extraBedCount={1}
      childWithoutBedCount={1}
      hotelMarginPercentage={10}
    >₹ 5,000.00</HotelRowPriceTooltip>);

    openTooltip();
    expect(screen.getByText('Grand Total').parentElement).toHaveTextContent('₹ 5,000.00');
    expect(screen.queryByText('Extra Bed Cost')).not.toBeInTheDocument();
    expect(screen.queryByText('Without Bed Cost')).not.toBeInTheDocument();
    expect(screen.queryByText(/Hotel Margin/)).not.toBeInTheDocument();
  });

  it('renders AxisRooms baseTotalPrice as the API total', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        provider: 'axisrooms',
        baseTotalPrice: 9600,
        hotelMarginPercentage: 6,
        hotelMarginAmount: 576,
        totalPrice: 10176,
      } as any}
      grandTotal={10176}
    >₹ 10,176.00</HotelRowPriceTooltip>);

    openTooltip();
    expect(screen.getByText('Total').parentElement).toHaveTextContent('₹ 9,600.00');
    expect(screen.getByText('Hotel Margin (6%)').parentElement).toHaveTextContent('₹ 576.00');
    expect(screen.getByText('Grand Total').parentElement).toHaveTextContent('₹ 10,176.00');
  });

  it('renders the canonical AxisRooms room equation without deriving it', () => {
    render(<HotelRowPriceTooltip
      hotel={{ provider: 'axisrooms', roomCount: 2, roomRate: 6800, totalRoomCost: 13600,
        totalHotelCost: 20034, selectedPriceSnapshot: { hotelMarginBaseAmount: 18900,
          hotelMarginPercentage: 6, hotelMarginAmount: 1134 } } as any}
      grandTotal={20034}
      roomCount={2}
    >â‚¹ 20,034.00</HotelRowPriceTooltip>);

    openTooltip();
    expect(screen.getByText('Room Cost').parentElement).toHaveTextContent('2 × ₹ 6,800.00 = ₹ 13,600.00');
  });
  it('keeps the tooltip grand total identical to the rendered row amount', () => {
    render(<HotelRowPriceTooltip
      hotel={{ provider: 'axisrooms', totalHotelCost: 18900, totalRoomCost: 13600, roomRate: 6800 } as any}
      grandTotal={20034}
      roomCount={2}
    >₹ 20,034.00</HotelRowPriceTooltip>);

    openTooltip();
    expect(screen.getByText('Grand Total').parentElement).toHaveTextContent('20,034.00');
  });

  it('falls back to the API snapshot when a normalized aggregate is zero', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        provider: 'axisrooms',
        hotelMarginBaseAmount: 0,
        totalHotelCost: 0,
        selectedPriceSnapshot: {
          hotelMarginBaseAmount: 9600,
          hotelMarginPercentage: 6,
          hotelMarginTotalAmount: 576,
          totalPrice: 10176,
        },
      } as any}
      grandTotal={0}
    >â‚¹ 10,176.00</HotelRowPriceTooltip>);

    openTooltip();
    expect(screen.getByText('Total').parentElement).toHaveTextContent('9,600.00');
    expect(screen.getByText('Hotel Margin (6%)').parentElement).toHaveTextContent('576.00');
    expect(screen.getByText('Grand Total').parentElement).toHaveTextContent('10,176.00');
  });

  it('groups multi-room costs by the selected physical-room category', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        provider: 'offline',
        totalHotelCost: 24000,
        selectedPriceSnapshot: {
          roomTypeBreakdown: [
            { roomType: 'Garden Cottage', roomCount: 1, roomRate: 6800, roomCost: 6800, childWithBedCount: 1, childWithBedRate: 1000, childWithBedCost: 1000, subtotal: 7800 },
            { roomType: 'Deluxe', roomCount: 1, roomRate: 7500, roomCost: 7500, childWithBedCount: 1, childWithBedRate: 1200, childWithBedCost: 1200, childWithoutBedCount: 1, childWithoutBedRate: 900, childWithoutBedCost: 900, subtotal: 9600 },
            { roomType: 'Garden Cottage', roomCount: 1, roomRate: 6800, roomCost: 6800, childWithBedCount: 1, childWithBedRate: 1000, childWithBedCost: 1000, subtotal: 7800 },
          ],
          hotelMarginBaseAmount: 25200,
          hotelMarginPercentage: 0,
          totalPrice: 25200,
        },
      } as any}
      grandTotal={25200}
      roomCount={3}
    >₹ 25,200.00</HotelRowPriceTooltip>);

    openTooltip();
    expect(screen.getByText('Garden Cottage').parentElement).toHaveTextContent('2 rooms');
    expect(screen.getByText('Deluxe').parentElement).toHaveTextContent('1 room');
    expect(screen.getByText('Garden Cottage').parentElement?.parentElement).toHaveTextContent('With Bed Cost');
    expect(screen.getByText('Without Bed Cost').parentElement).toHaveTextContent('1 x ₹ 900.00 = ₹ 900.00');
    expect(screen.getByText('Grand Total').parentElement).toHaveTextContent('25,200.00');
  });

  it('uses the mixed-room snapshot margin instead of a stale flattened row margin', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        hotelMarginTotalAmount: 1452,
        totalHotelCost: 23161,
        selectedPriceSnapshot: {
          hotelMarginBaseAmount: 21850,
          hotelMarginPercentage: 6,
          hotelMarginTotalAmount: 1311,
          roomTypeBreakdown: [
            { roomType: 'Garden Cottage', roomCount: 2, roomRate: 6800, roomCost: 13600, childWithBedCount: 2, childWithBedRate: 1000, childWithBedCost: 2000, subtotal: 15600 },
            { roomType: 'Deluxe', roomCount: 1, roomRate: 4450, roomCost: 4450, childWithBedCount: 1, childWithBedRate: 1000, childWithBedCost: 1000, childWithoutBedCount: 1, childWithoutBedRate: 800, childWithoutBedCost: 800, subtotal: 6250 },
          ],
        },
      } as any}
      grandTotal={23161}
      roomCount={3}
    >₹ 23,161.00</HotelRowPriceTooltip>);

    openTooltip();
    expect(screen.getByText('Hotel Margin (6%)').parentElement).toHaveTextContent('1,311.00');
    expect(screen.getByText('Grand Total').parentElement).toHaveTextContent('23,161.00');
  });

  it('renders offline meal-plan totals supplied by the API without recalculating live-provider rows', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        provider: 'offline',
        totalRoomCost: 8100,
        roomRate: 4050,
        extraBedCount: 1,
        extraBedRate: 750,
        totalExtraBedCost: 750,
        childWithoutBedCount: 1,
        childWithoutBedRate: 300,
        totalChildWithoutBedCost: 300,
        hotelMarginPercentage: 5,
        hotelMarginAmount: 457.5,
        hotelMarginBaseAmount: 13050.6,
        totalHotelCost: 13508.1,
        mealPlanCode: 'MAP',
        mealPlanBreakdown: {
          totalBreakfastCost: 0.6,
          totalLunchCost: 0,
          totalDinnerCost: 3900,
          totalMealPlanCost: 3900.6,
        },
      } as any}
      grandTotal={13508.1}
      roomCount={2}
    >₹ 13,508.10</HotelRowPriceTooltip>);

    openTooltip();
    const mealBox = screen.getByLabelText('Meal plan cost breakdown');
    expect(mealBox).not.toHaveTextContent('Breakfast Cost');
    expect(mealBox).toHaveTextContent('Dinner Cost₹ 3,900.00');
    expect(mealBox.textContent!.indexOf('Dinner Cost')).toBeLessThan(mealBox.textContent!.indexOf('Meal Plan (MAP)'));
    expect(mealBox).toHaveTextContent('Meal Plan (MAP)₹ 3,900.00');
    expect(screen.getByText('Total').parentElement).toHaveTextContent('₹ 13,050.60');
    expect(screen.getByText('Hotel Margin (5%)').parentElement).toHaveTextContent('₹ 457.50');
    expect(screen.getByText('Grand Total').parentElement).toHaveTextContent('₹ 13,508.10');
    expect(screen.queryByText('Lunch Cost')).not.toBeInTheDocument();
  });

  it('uses the selected night meal breakdown while keeping the full-stay total out of the row tooltip', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        provider: 'offline',
        totalRoomCost: 27000,
        roomRate: 5400,
        totalHotelCost: 47160,
        mealPlanCode: 'MAP',
        hotelMarginPercentage: 8,
        hotelMarginAmount: 2160,
        hotelMarginBaseAmount: 45000,
        selectedPriceSnapshot: {
          mealPlanBreakdown: {
            foodRequiredCount: 2,
            roomQuantity: 5,
            dinnerCostPerPerson: 600,
            totalDinnerCost: 18000,
            totalMealPlanCost: 18000,
          },
          nightlyRates: [
            { date: '2026-12-31', baseAmount: 27000 },
            { date: '2027-01-01', baseAmount: 24500 },
            { date: '2027-01-02', baseAmount: 24500 },
          ],
          nightlyMealPlanBreakdown: [
            { foodRequiredCount: 2, roomQuantity: 5, dinnerCostPerPerson: 600, totalDinnerCost: 6000, totalMealPlanCost: 6000 },
            { foodRequiredCount: 2, roomQuantity: 5, dinnerCostPerPerson: 600, totalDinnerCost: 6000, totalMealPlanCost: 6000 },
            { foodRequiredCount: 2, roomQuantity: 5, dinnerCostPerPerson: 600, totalDinnerCost: 6000, totalMealPlanCost: 6000 },
          ],
        },
      } as any}
      routeDate="2026-12-31"
      grandTotal={47160}
      roomCount={5}
    >₹ 47,160.00</HotelRowPriceTooltip>);

    openTooltip();
    const mealBox = screen.getByLabelText('Meal plan cost breakdown');
    expect(mealBox).toHaveTextContent('Dinner Cost / Night10 × ₹ 600.00 = ₹ 6,000.00');
    expect(mealBox).toHaveTextContent('Meal Plan (MAP) / Night₹ 6,000.00');
    expect(mealBox).not.toHaveTextContent('₹ 18,000.00');
    expect(screen.getByText('Total').parentElement).toHaveTextContent('₹ 33,000.00');
    expect(screen.getByText('Hotel Margin (8%)').parentElement).toHaveTextContent('₹ 2,160.00');
    expect(screen.getByText('Grand Total').parentElement).toHaveTextContent('₹ 35,160.00');
  });

  it('uses specific offline snapshot supplement amounts instead of flattened row aggregates', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        provider: 'offline',
        totalRoomCost: 7400,
        roomRate: 3700,
        extraBedCount: 1,
        extraBedRate: 1000,
        totalExtraBedCost: 7400,
        childWithoutBedCount: 1,
        childWithoutBedRate: 700,
        totalChildWithoutBedCost: 2700,
        selectedPriceSnapshot: {
          extraBedAmount: 1000,
          childWithoutBedAmount: 700,
        },
      } as any}
      grandTotal={12705.60}
      roomCount={2}
    >₹ 12,705.60</HotelRowPriceTooltip>);

    openTooltip();
    expect(screen.getByText('Extra Bed Cost').parentElement).toHaveTextContent('1 × ₹ 1,000.00 = ₹ 1,000.00');
    expect(screen.getByText('Without Bed Cost').parentElement).toHaveTextContent('1 × ₹ 700.00 = ₹ 700.00');
  });

  it('shows Included when every applicable meal rate is below ₹1', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        provider: 'offline',
        totalRoomCost: 5000,
        roomRate: 5000,
        totalHotelCost: 5000,
        mealPlanCode: 'AP',
        mealPlanBreakdown: {
          foodRequiredCount: 3,
          roomQuantity: 2,
          breakfastCostPerPerson: 0.1,
          lunchCostPerPerson: 0.1,
          dinnerCostPerPerson: 0.1,
          totalBreakfastCost: 0.6,
          totalLunchCost: 0.6,
          totalDinnerCost: 0.6,
          totalMealPlanCost: 1.8,
        },
      } as any}
      grandTotal={5000}
      roomCount={1}
    >₹ 5,000.00</HotelRowPriceTooltip>);

    openTooltip();
    const mealBox = screen.getByLabelText('Meal plan cost breakdown');
    expect(mealBox).toHaveTextContent('Meal Plan (AP)Included');
    expect(mealBox).not.toHaveTextContent('Breakfast Cost');
    expect(mealBox).not.toHaveTextContent('Lunch Cost');
    expect(mealBox).not.toHaveTextContent('Dinner Cost');
  });

  it('never displays lunch for MAP even if an old API breakdown contains it', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        provider: 'offline',
        totalRoomCost: 5000,
        roomRate: 5000,
        totalHotelCost: 6500,
        mealPlanCode: 'MAP',
        mealPlanBreakdown: {
          foodRequiredCount: 3,
          roomQuantity: 2,
          breakfastCostPerPerson: 0.1,
          lunchCostPerPerson: 1000,
          dinnerCostPerPerson: 900,
          totalBreakfastCost: 0.6,
          totalLunchCost: 6000,
          totalDinnerCost: 5400,
          totalMealPlanCost: 11400.6,
        },
      } as any}
      grandTotal={6500}
      roomCount={1}
    >₹ 6,500.00</HotelRowPriceTooltip>);

    openTooltip();
    const mealBox = screen.getByLabelText('Meal plan cost breakdown');
    expect(mealBox).not.toHaveTextContent('Lunch Cost');
    expect(mealBox).toHaveTextContent('Dinner Cost6 × ₹ 900.00 = ₹ 5,400.00');
    expect(mealBox).toHaveTextContent('Meal Plan (MAP)₹ 5,400.00');
  });

  it.each([
    {
      hotelName: 'SHOLA CROWN RESORT',
      totalExtraBedCost: 1000,
      extraBedAmount: 1500,
      totalChildWithoutBedCost: 500,
      childWithoutBedAmount: 1000,
      extraBedRate: 1500,
      childWithoutBedRate: 1000,
    },
    {
      hotelName: 'Elephant Route',
      totalExtraBedCost: 7400,
      extraBedAmount: 1000,
      totalChildWithoutBedCost: 2700,
      childWithoutBedAmount: 500,
      extraBedRate: 1000,
      childWithoutBedRate: 500,
    },
  ])('uses rate-specific offline supplement amounts for $hotelName', ({ hotelName, ...amounts }) => {
    render(<HotelRowPriceTooltip
      hotel={{
        hotelName,
        provider: 'offline',
        totalRoomCost: 7400,
        roomRate: 3700,
        extraBedCount: 1,
        childWithoutBedCount: 1,
        totalHotelCost: 13582.60,
        ...amounts,
      } as any}
      grandTotal={13582.60}
      roomCount={2}
    >₹ 13,582.60</HotelRowPriceTooltip>);

    openTooltip();
    expect(screen.getByText('Extra Bed Cost').parentElement).toHaveTextContent(`1 × ₹ ${Number(amounts.extraBedRate).toLocaleString('en-IN', { minimumFractionDigits: 2 })} = ₹ ${Number(amounts.extraBedAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
    expect(screen.getByText('Without Bed Cost').parentElement).toHaveTextContent(`1 × ₹ ${Number(amounts.childWithoutBedRate).toLocaleString('en-IN', { minimumFractionDigits: 2 })} = ₹ ${Number(amounts.childWithoutBedAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
  });

  it('renders the TBO MAP fallback in the shared meal box', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        provider: 'tbo',
        totalRoomCost: 10000,
        totalHotelCost: 11800,
        tboMapFallbackApplied: true,
        tboMapFallbackSourceMealPlan: 'CP',
        tboMapFallbackDinnerRate: 900,
        tboMapFallbackDinnerPerNight: 1800,
        tboMapFallbackDinnerTotal: 5400,
      } as any}
      grandTotal={11800}
      roomCount={1}
    >₹ 11,800.00</HotelRowPriceTooltip>);

    openTooltip();
    const mealBox = screen.getByLabelText('Meal plan cost breakdown');
    expect(mealBox).toHaveTextContent('Dinner Cost2 × ₹ 900.00 = ₹ 1,800.00');
    expect(mealBox).toHaveTextContent('Meal Plan (MAP)₹ 1,800.00');
    expect(screen.queryByText('Supplier Plan')).not.toBeInTheDocument();
  });

  it('renders separate lunch and dinner components for a TBO CP to AP fallback', () => {
    render(<HotelRowPriceTooltip
      hotel={{
        provider: 'tbo',
        mealPlan: 'AP',
        totalRoomCost: 10000,
        totalHotelCost: 28000,
        tboMapFallbackApplied: true,
        tboMapFallbackTargetMealPlan: 'AP',
        tboMapFallbackLunchRate: 1500,
        tboMapFallbackLunchPerNight: 4500,
        tboMapFallbackLunchTotal: 9000,
        tboMapFallbackDinnerRate: 1500,
        tboMapFallbackDinnerComponentPerNight: 4500,
        tboMapFallbackDinnerComponentTotal: 9000,
        tboMapFallbackDinnerTotal: 18000,
      } as any}
      grandTotal={28000}
      roomCount={1}
    >₹ 28,000.00</HotelRowPriceTooltip>);

    openTooltip();
    const mealBox = screen.getByLabelText('Meal plan cost breakdown');
    expect(mealBox).toHaveTextContent('Lunch Cost3 × ₹ 1,500.00 = ₹ 4,500.00');
    expect(mealBox).toHaveTextContent('Dinner Cost3 × ₹ 1,500.00 = ₹ 4,500.00');
    expect(mealBox).toHaveTextContent('Meal Plan (AP)₹ 9,000.00');
    expect(screen.queryByText('Lunch Rate')).not.toBeInTheDocument();
    expect(screen.queryByText('Dinner Rate')).not.toBeInTheDocument();
  });
});
