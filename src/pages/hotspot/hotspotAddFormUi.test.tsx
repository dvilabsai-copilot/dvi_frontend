import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useRef, useState, type FormEvent } from 'react';
import { HotspotFormView } from './HotspotFormView';
import { toast } from 'sonner';

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), message: vi.fn() },
}));

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const SLOT = { start: '06:00 AM', end: '08:00 AM' };
type DayHours = { is24Hours: boolean; closed24Hours: boolean; timeSlots: Array<{ start: string; end: string }> };
type Days = Record<string, DayHours>;

function hours(mode: 'slots' | 'open24' | 'closed24' | 'incomplete' = 'slots'): Days {
  const result = Object.fromEntries(DAYS.map(day => [day, {
    is24Hours: false, closed24Hours: false, timeSlots: [],
  }])) as Days;
  result.monday = {
    is24Hours: mode === 'open24',
    closed24Hours: mode === 'closed24',
    timeSlots: mode === 'slots' ? [{ ...SLOT }, { start: '09:00 AM', end: '11:00 AM' }] :
      mode === 'incomplete' ? [{ start: '06:00 AM', end: '' }] : [],
  };
  return result;
}

function TimePickerStub({ value, onChange, disabled }: {
  value: string; onChange: (value: string) => void; disabled?: boolean;
}) {
  return <input aria-label="Timings" value={value} disabled={disabled} onChange={e => onChange(e.target.value)} />;
}

function Harness({ hidden = true, isEdit = false, initialHours = hours(), loading = false, canEditDisclaimer = true }: {
  hidden?: boolean; isEdit?: boolean; initialHours?: Days; loading?: boolean; canEditDisclaimer?: boolean;
}) {
  const [form, setForm] = useState<any>({
    name: '', type: null, priority: 0, description: '', landmark: '', address: '',
    adultCost: 0, childCost: 0, infantCost: 0, foreignAdultCost: 0,
    foreignChildCost: 0, foreignInfantCost: 0, rating: 0,
    latitude: '', longitude: '', duration: '01:00', videoUrl: '',
    locations: [], toLocations: [], galleryImages: [], parkingCharges: {},
    openingHours: initialHours,
  });
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const context = {
    navigate: vi.fn(), isEdit, form, setForm, loading,
    options: { types: [], locations: [], vehicleTypes: [] },
    hotspotTypeInput: '', setHotspotTypeInput: vi.fn(),
    locationInput: '', setLocationInput: vi.fn(), locationOpen: false, setLocationOpen: vi.fn(),
    toLocationInput: '', setToLocationInput: vi.fn(), toLocationOpen: false, setToLocationOpen: vi.fn(),
    pendingGalleryFiles: [], galleryInputRef, onUploadFiles: vi.fn(),
    vehNamesById: {}, locationOptionsFiltered: [], toLocationOptionsFiltered: [],
    addLocation: vi.fn(), removeLocation: vi.fn(), addToLocation: vi.fn(), removeToLocation: vi.fn(),
    normalizeDurationHHmm: (value: string) => value, DAYS, TimePickerField: TimePickerStub,
    specialOpeningDates: [], formatSpecialDateForDisplay: (date: string) => date,
    handleDeleteSpecialDate: vi.fn(), showSpecialDateForm: false,
    setShowSpecialDateForm: vi.fn(), specialDateForm: {
      date: '', endDate: '', isClosed: false, start: '', end: '', note: '',
    },
    setSpecialDateForm: vi.fn(), handleSaveSpecialDate: vi.fn(), handleCancelSpecialDate: vi.fn(),
    handleSubmit: vi.fn((e: FormEvent) => e.preventDefault()),
    timingSaving: false, saveOpeningHoursOnly: vi.fn(),
    hideAdminAccountsHotspotFields: hidden, canEditDisclaimer,
  };
  return <>
    <HotspotFormView context={context} />
    <output data-testid="saved-form-state">{JSON.stringify(form)}</output>
  </>;
}

function mount({ path = '/hotspots/new', hidden = true, isEdit = false,
  initialHours = hours(), loading = false, canEditDisclaimer = true }:
  { path?: string; hidden?: boolean; isEdit?: boolean; initialHours?: Days; loading?: boolean; canEditDisclaimer?: boolean } = {}) {
  return render(<MemoryRouter initialEntries={[path]}>
    <Harness hidden={hidden} isEdit={isEdit} initialHours={initialHours} loading={loading} canEditDisclaimer={canEditDisclaimer} />
  </MemoryRouter>);
}

function currentState(): { openingHours: Days } {
  return JSON.parse(screen.getByTestId('saved-form-state').textContent || '{}');
}

beforeEach(() => {
  vi.clearAllMocks();
  const slot = document.createElement('div');
  slot.id = 'dvi-hotspot-add-header-slot';
  document.body.appendChild(slot);
});
afterEach(() => { document.getElementById('dvi-hotspot-add-header-slot')?.remove(); });

describe('Hotspot Add Form: header, role isolation, Monday All Days', () => {
  it.each([false, true])('shows an optional disclaimer for admin on Add/Edit (edit=%s)', (isEdit) => {
    mount({ path: isEdit ? '/hotspots/123/edit' : '/hotspots/new', isEdit });
    const field = screen.getByLabelText('Hotspot Disclaimer (Optional)');
    expect(field).not.toBeRequired();
    expect(field).toHaveValue('');
    fireEvent.change(field, { target: { value: 'Remove footwear' } });
    expect(currentState()).toMatchObject({ disclaimer: 'Remove footwear' });
    fireEvent.change(field, { target: { value: '' } });
    expect(currentState()).toMatchObject({ disclaimer: '' });
  });
  it('does not expose the disclaimer editor to other roles', () => {
    mount({ canEditDisclaimer: false });
    expect(screen.queryByLabelText('Hotspot Disclaimer (Optional)')).not.toBeInTheDocument();
  });

  it('associates all five portal inputs with the real form and keeps native required validation', async () => {
    mount();
    const form = document.getElementById('dvi-hotspot-add-form') as HTMLFormElement;
    expect(form).toBeTruthy();
    await waitFor(() => expect(document.querySelector('[data-dvi-hotspot-add-quickfields]')).toBeTruthy());
    for (const id of ['name', 'priority', 'latitude', 'longitude', 'duration']) {
      const input = document.getElementById(id) as HTMLInputElement;
      expect(input).toBeTruthy();
      expect(input.form).toBe(form);
      expect(input.required).toBe(true);
      expect(document.querySelectorAll('#' + id)).toHaveLength(1);
    }
    const name = document.getElementById('name') as HTMLInputElement;
    expect(name.validity.valueMissing).toBe(true);
    fireEvent.change(name, { target: { value: 'Test hotspot' } });
    expect(name.validity.valueMissing).toBe(false);
    expect(screen.queryByText('Basic Info')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Hotspot Type *')).not.toBeInTheDocument();
  });

  it('does not move fields into the header on Edit Hotspot', () => {
    mount({ path: '/hotspots/123/edit', isEdit: true });
    expect(document.querySelector('[data-dvi-hotspot-add-quickfields]')).toBeNull();
    expect(screen.getByText('Basic Info')).toBeInTheDocument();
    expect(document.querySelectorAll('#name')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /All Days —/i })).toBeNull();
  });

  it('keeps the original layout when the Admin/Accounts/Travel Expert role gate is false', () => {
    mount({ hidden: false });
    expect(document.querySelector('[data-dvi-hotspot-add-quickfields]')).toBeNull();
    expect(screen.getByLabelText('Hotspot Type *')).toBeInTheDocument();
    expect(screen.getByText('Basic Info')).toBeInTheDocument();
  });

  it('All Days is highlighted, available before initial save, and copies independent Monday slots', () => {
    mount({ initialHours: hours('slots') });
    const button = screen.getByRole('button', { name: /All Days — copy Monday/i });
    expect(button).toBeEnabled();
    expect(button).toHaveClass('bg-violet-600');
    fireEvent.click(button);
    const selected = currentState().openingHours;
    for (const day of DAYS) {
      expect(selected[day].timeSlots).toEqual([
        { ...SLOT }, { start: '09:00 AM', end: '11:00 AM' },
      ]);
    }
    expect(selected.tuesday.timeSlots).not.toBe(selected.monday.timeSlots);
    expect(toast.success).toHaveBeenCalled();
  });

  it.each([['open24', 'is24Hours'], ['closed24', 'closed24Hours']] as const)(
    'copies Monday %s mode to the full week', (mode, flag) => {
      mount({ initialHours: hours(mode) });
      fireEvent.click(screen.getByRole('button', { name: /All Days — copy Monday/i }));
      for (const day of DAYS) {
        expect(currentState().openingHours[day][flag]).toBe(true);
        expect(currentState().openingHours[day].timeSlots).toEqual([]);
      }
    },
  );

  it('rejects incomplete Monday times without overwriting Tuesday', () => {
    mount({ initialHours: hours('incomplete') });
    fireEvent.click(screen.getByRole('button', { name: /All Days — copy Monday/i }));
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Complete Monday'));
    expect(currentState().openingHours.tuesday.timeSlots).toEqual([]);
  });

  it('disables All Days during an in-flight save', () => {
    mount({ loading: true });
    expect(screen.getByRole('button', { name: /All Days — copy Monday/i })).toBeDisabled();
  });
});
