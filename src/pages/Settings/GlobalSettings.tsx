// FILE: src/pages/Settings/GlobalSettings.tsx

import { useCallback, useEffect, useRef, useState, lazy, Suspense } from "react";
import { useToast } from "@/components/ui/use-toast";
import { WholeTripSettings } from "./WholeTripSettings";
import { DateMarginRules, TransportMarginCard, emptyServiceMarginConfig } from "./ServiceMarginSettings";
import { USER_ROLES } from "@/constants/systemRoles";
import { isImpersonationBrowserSession } from "@/lib/api";
import { getAuthenticatedRoleId } from "@/services/accessControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Check,
  ChevronsUpDown,
  X,
} from "lucide-react";
import {
  locationsApi,
  type CityAutosuggestOption,
} from "@/services/locations";
import {
  getGlobalSettings,
  updateGlobalSettings,
  getStates,
  getStateConfig,
  updateStateConfig,
  getExtraMarginVendors,
  getExtraMarginRules,
  createExtraMarginRule,
  updateExtraMarginRule,
  deleteExtraMarginRule,
  DEFAULT_HOLD_REMINDER_MILESTONES,
  normalizeHoldReminderMilestones,
  type GlobalSettings,
  type State,
  type ExtraMarginVendorOption,
  type ExtraMarginRule,
  type ExtraMarginRuleInput,
} from "@/services/GlobalSettingsService";


const RichTextEditor = lazy(() =>
  import("@/components/ui/rich-text-editor").then(
    (module) => ({
      default: module.RichTextEditor,
    }),
  ),
);

const EMPTY_EXTRA_MARGIN_RULE: ExtraMarginRuleInput = {
  vendor_ids: [],
  min_nights: 1,
  max_nights: 2,
  adjustment_type: "percentage",
  adjustment_value: 0,
  application_mode: "override",
  priority: 0,
  status: 1,
};

type HoldReminderBand = keyof typeof DEFAULT_HOLD_REMINDER_MILESTONES;

const formatHoldDuration = (hours: number) => `${hours} hours${hours > 0 && hours % 24 === 0 ? ` (${hours / 24} days)` : ""}`;

const getHoldReminderHours = (serialized: string, band: HoldReminderBand) => {
  try {
    const parsed = JSON.parse(normalizeHoldReminderMilestones(serialized)) as Record<string, unknown>;
    const values = parsed[band];
    return Array.isArray(values) ? values.map(Number).filter(Number.isFinite).join(", ") : DEFAULT_HOLD_REMINDER_MILESTONES[band].join(", ");
  } catch {
    return DEFAULT_HOLD_REMINDER_MILESTONES[band].join(", ");
  }
};

const updateHoldReminderHours = (serialized: string, band: HoldReminderBand, input: string) => {
  const current = JSON.parse(normalizeHoldReminderMilestones(serialized)) as Record<string, unknown>;
  const values = input.split(",").map((value) => value.trim()).filter(Boolean).map(Number);
  return JSON.stringify({ ...current, [band]: values });
};

const buildSameCityPreviewStages = (
  cityHotspotCount: number,
  maxPriority: number,
  baseIncrement: number,
): number[] => {
  const safeMaxPriority = Math.max(1, Math.trunc(Number(maxPriority) || 30));
  const safeBaseIncrement = Math.min(
    safeMaxPriority,
    Math.max(1, Math.trunc(Number(baseIncrement) || 10)),
  );
  const effectiveCount = Math.min(
    Math.max(0, Math.trunc(Number(cityHotspotCount) || 0)),
    safeMaxPriority,
  );
  if (effectiveCount === 0) return [];

  const scaledIncrement = Math.max(
    1,
    Math.floor((effectiveCount * safeBaseIncrement) / safeMaxPriority),
  );
  const stageCount = Math.ceil(safeMaxPriority / safeBaseIncrement);

  return Array.from({ length: stageCount }, (_, index) =>
    index + 1 >= stageCount
      ? effectiveCount
      : Math.min(effectiveCount, (index + 1) * scaledIncrement),
  );
};

type CitySearchSelectProps = {
  value: number;
  selectedLabel: string;
  placeholder: string;
  disabledCityId?: number;
  selectedCityIds?: readonly number[];
  onSelect: (
    city: CityAutosuggestOption,
  ) => void;
};
const CitySearchSelect = ({
  value,
  selectedLabel,
  placeholder,
  disabledCityId,
  selectedCityIds,
  onSelect,
}: CitySearchSelectProps) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState<
  CityAutosuggestOption[]
>([]);
  const [searching, setSearching] =
    useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    const normalizedSearch = search.trim();

    if (normalizedSearch.length < 2) {
      setOptions([]);
      setSearching(false);
      return;
    }

    let cancelled = false;

    const timer = window.setTimeout(
  async () => {
    try {
      setSearching(true);

     const dropdowns =
  await locationsApi.dropdowns({
    citySearch:
      normalizedSearch,
    countryId: 101,
    limit: 20,
  });

if (!cancelled) {
  setOptions(
    dropdowns.cities || [],
  );
}
    } catch (error) {
      if (!cancelled) {
        setOptions([]);
      }

      console.error(
        "Failed to search cities",
        error,
      );
    } finally {
      if (!cancelled) {
        setSearching(false);
      }
    }
  },
  300,
);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, search]);

  const visibleOptions = options.filter(
    (city) => city.id !== disabledCityId && !selectedCityIds?.includes(city.id),
  );

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);

        if (!nextOpen) {
          setSearch("");
          setOptions([]);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between font-normal"
        >
          <span className="truncate">
            {value && selectedLabel
              ? selectedLabel
              : placeholder}
          </span>

          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        className="w-[var(--radix-popover-trigger-width)] p-0"
        align="start"
      >
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Type at least 2 letters..."
            value={search}
            onValueChange={setSearch}
          />

          <CommandList>
            {search.trim().length < 2 ? (
              <div className="px-3 py-6 text-center text-sm text-muted-foreground">
                Type at least 2 letters to
                search.
              </div>
            ) : searching ? (
              <div className="px-3 py-6 text-center text-sm text-muted-foreground">
                Searching cities...
              </div>
            ) : visibleOptions.length === 0 ? (
              <div className="px-3 py-6 text-center text-sm text-muted-foreground">
                No city found.
              </div>
            ) : (
              <CommandGroup>
                {visibleOptions.map((city) => (
                  <CommandItem
                    key={city.id}
                    value={`${city.name}-${city.id}`}
                    onSelect={() => {
                      onSelect(city);
                      setOpen(false);
                      setSearch("");
                      setOptions([]);
                    }}
                  >
                    {value === city.id && (
                      <Check className="mr-2 h-4 w-4" />
                    )}

                    <span>{city.name}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

type VendorMultiSelectProps = {
  options: ExtraMarginVendorOption[];
  value: number[];
  search: string;
  onSearchChange: (value: string) => void;
  onChange: (value: number[]) => void;
};

const VendorMultiSelect = ({
  options,
  value,
  search,
  onSearchChange,
  onChange,
}: VendorMultiSelectProps) => {
  const [open, setOpen] = useState(false);

  const containerRef =
    useRef<HTMLDivElement>(null);

  // Remove invalid / empty vendor rows returned
  // from the API before displaying them.
  const validOptions = options
    .map((option) => ({
      ...option,
      label: String(option.label ?? "").trim(),
    }))
    .filter(
      (option) =>
        Number(option.id) > 0 &&
        option.label.length > 0,
    );

  const normalizedSearch = search
    .trim()
    .toLowerCase();

  const filteredOptions = validOptions.filter(
    (option) =>
      !normalizedSearch ||
      option.label
        .toLowerCase()
        .includes(normalizedSearch),
  );

  const selectedOptions = validOptions.filter(
    (option) => value.includes(option.id),
  );

  useEffect(() => {
    const handleClickOutside = (
      event: MouseEvent,
    ) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(
          event.target as Node,
        )
      ) {
        setOpen(false);
      }
    };

    document.addEventListener(
      "mousedown",
      handleClickOutside,
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleClickOutside,
      );
    };
  }, []);

  const toggleVendor = (vendorId: number) => {
    if (value.includes(vendorId)) {
      onChange(
        value.filter((id) => id !== vendorId),
      );
      return;
    }

    onChange([...value, vendorId]);
  };

  return (
    <div
      ref={containerRef}
      className="space-y-2"
    >
      <div className="relative">
        <Input
          value={search}
          placeholder="Search Vendors"
          onClick={() => setOpen(true)}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            onSearchChange(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setOpen(false);
              event.currentTarget.blur();
            }
          }}
        />

        {open && (
          <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-48 overflow-y-auto rounded-md border bg-background shadow-md">
            {filteredOptions.length === 0 ? (
              <div className="p-3 text-sm text-muted-foreground">
                No vendors found.
              </div>
            ) : (
              filteredOptions.map((vendor) => {
                const checked =
                  value.includes(vendor.id);

                return (
                  <label
                    key={vendor.id}
                    className="flex cursor-pointer items-center gap-2 border-b px-3 py-2 last:border-b-0 hover:bg-muted"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        toggleVendor(vendor.id)
                      }
                    />

                    <span className="text-sm">
                      {vendor.label}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        )}
      </div>

      {selectedOptions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedOptions.map((vendor) => (
            <div
              key={vendor.id}
              className="flex items-center gap-2 rounded-md border bg-muted px-2 py-1 text-sm"
            >
              <span>{vendor.label}</span>

              <button
                type="button"
                className="text-muted-foreground hover:text-foreground"
                onClick={() =>
                  toggleVendor(vendor.id)
                }
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const GlobalSettingsPage = () => {
  const { toast } = useToast();
  const canSetHotspotAi = getAuthenticatedRoleId() === USER_ROLES.ADMIN && !isImpersonationBrowserSession();
  const savedHotspotAi = useRef(false);
  const savedOyoBlocking = useRef(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hotelMarginEditing, setHotelMarginEditing] = useState(false);
  const [transportMarginEditing, setTransportMarginEditing] = useState(false);
    const [settings, setSettings] =
    useState<GlobalSettings | null>(null);

const [states, setStates] =
  useState<State[]>([]);

const [extraMarginRules, setExtraMarginRules] =
  useState<ExtraMarginRule[]>([]);

const [vendors, setVendors] =
  useState<ExtraMarginVendorOption[]>([]);

const [vendorSearch, setVendorSearch] =
  useState("");

const [ruleForm, setRuleForm] =
  useState<ExtraMarginRuleInput>({
    ...EMPTY_EXTRA_MARGIN_RULE,
  });

const [editingRuleId, setEditingRuleId] =
  useState<number | null>(null);

const [ruleSaving, setRuleSaving] =
  useState(false);
  const commonBufferTimeRef = useRef<HTMLInputElement>(null);
  const flightBufferTimeRef = useRef<HTMLInputElement>(null);
  const trainBufferTimeRef = useRef<HTMLInputElement>(null);
  const roadBufferTimeRef = useRef<HTMLInputElement>(null);

  const loadSettings = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getGlobalSettings();
      savedHotspotAi.current = data.automatic_hotspot_ai_enabled;
      savedOyoBlocking.current = data.block_oyo_hotels === true;
      setSettings(data);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load global settings",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const loadStates = useCallback(async () => {
    try {
      const data = await getStates();
      setStates(data);
    } catch (error) {
      console.error("Failed to load states", error);
    }
  }, []);

  const handleStateChange = async (stateId: string) => {
    const selectedState = states.find((state) => state.id === stateId);
    setSettings((current) => current ? {
      ...current,
      state_id: stateId,
      state_name: selectedState?.name || "",
      onground_support_number: "",
      escalation_call_number: "",
    } : current);

    try {
      const config = await getStateConfig(stateId);
      setSettings((current) => current ? {
        ...current,
        state_id: String(config.stateId),
        state_name: config.stateName,
        onground_support_number: config.vehicleOngroundSupportNumber || "",
        escalation_call_number: config.vehicleEscalationCallNumber || "",
      } : current);
    } catch (error) {
      console.error("Failed to load state configuration", error);
    }
  };

  const loadExtraMarginData =
  useCallback(async () => {
    try {
      const [vendorRows, ruleRows] =
  await Promise.all([
    getExtraMarginVendors(),
    getExtraMarginRules(),
  ]);

      setVendors(vendorRows);
      setExtraMarginRules(ruleRows);
    } catch (error) {
      console.error(
        "Failed to load extra margin settings",
        error,
      );
    }
  }, []);

  useEffect(() => {
    void loadSettings();
    void loadStates();
    void loadExtraMarginData();
  }, [
    loadSettings,
    loadStates,
    loadExtraMarginData,
  ]);

   const resetExtraMarginRuleForm = () => {
  setEditingRuleId(null);

  setRuleForm({
    ...EMPTY_EXTRA_MARGIN_RULE,
  });

  setVendorSearch("");
};

 const handleSaveExtraMarginRule = async () => {
  if (!ruleForm.vendor_ids.length) {
    toast({
      title: "Validation Error",
      description:
        "Please select at least one vendor",
      variant: "destructive",
    });
    return;
  }

 if (
  ruleForm.min_nights < 1 ||
  ruleForm.max_nights < ruleForm.min_nights
) {
  toast({
    title: "Validation Error",
    description:
      "Maximum nights must be greater than or equal to minimum nights",
    variant: "destructive",
  });
  return;
}

if (
  ruleForm.adjustment_type === "percentage" &&
  ruleForm.adjustment_value > 100
) {
  toast({
    title: "Validation Error",
    description:
      "Percentage cannot be greater than 100",
    variant: "destructive",
  });
  return;
}

    try {
      setRuleSaving(true);

      if (editingRuleId) {
        await updateExtraMarginRule(
          editingRuleId,
          ruleForm,
        );
      } else {
        await createExtraMarginRule(ruleForm);
      }

      await loadExtraMarginData();
      resetExtraMarginRuleForm();

      toast({
        description: editingRuleId
          ? "Extra margin rule updated successfully"
          : "Extra margin rule added successfully",
      });
   } catch (error) {
  console.error(
    "Failed to save extra margin rule",
    error,
  );

  toast({
    title: "Error",
    description:
      error instanceof Error &&
      error.message
        ? error.message
        : "Failed to save extra margin rule",
    variant: "destructive",
  });
} finally {
      setRuleSaving(false);
    }
  };

const handleEditExtraMarginRule = (
  rule: ExtraMarginRule,
) => {
  setEditingRuleId(rule.rule_id);

  setRuleForm({
    vendor_ids: [...rule.vendor_ids],
    min_nights: rule.min_nights,
    max_nights: rule.max_nights,
    adjustment_type: rule.adjustment_type,
    adjustment_value: rule.adjustment_value,
    application_mode: rule.application_mode,
    priority: rule.priority,
    status: rule.status === 0 ? 0 : 1,
  });

  setVendorSearch("");
};
  const handleDeleteExtraMarginRule = async (
    ruleId: number,
  ) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this extra margin rule?",
    );

    if (!confirmed) return;

    try {
      await deleteExtraMarginRule(ruleId);
      await loadExtraMarginData();

      if (editingRuleId === ruleId) {
        resetExtraMarginRuleForm();
      }

      toast({
        description:
          "Extra margin rule deleted successfully",
      });
    } catch (error) {
      toast({
        title: "Error",
        description:
          "Failed to delete extra margin rule",
        variant: "destructive",
      });
    }
  };
  const handleSave = async () => {
    if (!settings) return;
    if (hotelMarginEditing || transportMarginEditing) {
      toast({ title: "Complete margin rule", description: "Apply or cancel the open date-wise margin rule before updating.", variant: "destructive" });
      return;
    }
    const transportRate = settings.dvi_service_margin_config?.transportDefault;
    if (canSetHotspotAi && transportRate && (!Number.isFinite(transportRate.percentage) || transportRate.percentage < 0 || transportRate.percentage > 100 || Math.abs(transportRate.percentage * 100 - Math.round(transportRate.percentage * 100)) > 1e-7)) {
      toast({ title: "Invalid transport margin", description: "Enter a percentage from 0 to 100 with up to 2 decimal places.", variant: "destructive" });
      return;
    }

    try {
      const settingsToSave = {
        ...settings,
        common_buffer_time: commonBufferTimeRef.current?.value ?? settings.common_buffer_time,
        flight_buffer_time: flightBufferTimeRef.current?.value ?? settings.flight_buffer_time,
        train_buffer_time: trainBufferTimeRef.current?.value ?? settings.train_buffer_time,
        road_buffer_time: roadBufferTimeRef.current?.value ?? settings.road_buffer_time,
      };
      setSaving(true);
      const hotspotAi = settingsToSave.automatic_hotspot_ai_enabled;
      const blockOyo = settingsToSave.block_oyo_hotels === true;
      const updated = await updateGlobalSettings(
        settingsToSave,
        canSetHotspotAi && hotspotAi !== savedHotspotAi.current ? hotspotAi : undefined,
        canSetHotspotAi && blockOyo !== savedOyoBlocking.current ? blockOyo : undefined,
        canSetHotspotAi ? settingsToSave.dvi_service_margin_config ?? undefined : undefined,
      );
      savedHotspotAi.current = updated.automatic_hotspot_ai_enabled;
      savedOyoBlocking.current = updated.block_oyo_hotels === true;
      setSettings((current) => current && ({
        ...current,
        automatic_hotspot_ai_enabled: updated.automatic_hotspot_ai_enabled,
        block_oyo_hotels: updated.block_oyo_hotels === true,
        dvi_service_margin_config: updated.dvi_service_margin_config,
      }));
      if (settingsToSave.state_id) {
        await updateStateConfig({
          stateId: settingsToSave.state_id,
          vehicleOngroundSupportNumber: settingsToSave.onground_support_number || null,
          vehicleEscalationCallNumber: settingsToSave.escalation_call_number || null,
        });
      }
      toast({
        description: "Global settings updated successfully",
      });
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof Error && error.message
            ? error.message
            : "Failed to update settings",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-6">Loading...</div>;
  }

  if (!settings) {
    return <div className="p-6">No settings found</div>;
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Global Settings</h1>
      </div>

      <div className="space-y-6 pb-24">
        {/* State Configuration */}
        <Card>
          <CardHeader>
            <CardTitle className="text-pink-600">State Configuration</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="global-state-name">State Name *</Label>
              <Select
                value={settings.state_id || ""}
                onValueChange={(value) => void handleStateChange(value)}
              >
                <SelectTrigger id="global-state-name">
                  <SelectValue placeholder="Select State" />
                </SelectTrigger>
                <SelectContent>
                  {states.map((state) => (
                    <SelectItem key={state.id} value={state.id}>
                      {state.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="global-onground-support-number">On Ground Support Number *</Label>
              <Input
                id="global-onground-support-number"
                value={settings.onground_support_number || ""}
                onChange={(e) => setSettings({ ...settings, onground_support_number: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="global-escalation-call-number">Escalation Call Number *</Label>
              <Input
                id="global-escalation-call-number"
                value={settings.escalation_call_number || ""}
                onChange={(e) => setSettings({ ...settings, escalation_call_number: e.target.value })}
              />
            </div>
          </CardContent>
        </Card>

        {/* Hotel API Configurations */}
        <Card>
          <CardHeader>
            <CardTitle className="text-pink-600">Hotel API Configurations</CardTitle>
            <CardDescription>VSR Hotel Eligible Countries</CardDescription>
          </CardHeader>
          <CardContent>
            <div>
              <Label htmlFor="global-tbo-eligible-country">Choosen Country *</Label>
              <Input
                id="global-tbo-eligible-country"
                value={settings.tbo_eligible_country || ""}
                onChange={(e) => setSettings({ ...settings, tbo_eligible_country: e.target.value })}
                placeholder="India"
              />
            </div>
            <div className="mt-4">
              <Label htmlFor="global-vsr-hotel-card-limit">VSR Hotel Card Limit *</Label>
              <Input
                id="global-vsr-hotel-card-limit"
                type="number"
                min={1}
                max={500}
                value={settings.vsr_hotel_card_limit ?? 50}
                onChange={(e) => setSettings({
                  ...settings,
                  vsr_hotel_card_limit: Math.max(1, Math.min(500, Number(e.target.value) || 50)),
                })}
              />
              <p className="mt-1 text-xs text-slate-500">
                Maximum unique VSR hotel cards per city/stay, including priority hotels.
              </p>
            </div>
            <div className="mt-4">
              <Label htmlFor="global-show-ep-hotels">Show EP Hotels</Label>
              <Select
                value={settings.show_ep_hotels === 1 ? "1" : "0"}
                onValueChange={(value) => setSettings({ ...settings, show_ep_hotels: value === "1" ? 1 : 0 })}
              >
                <SelectTrigger id="global-show-ep-hotels">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Hidden</SelectItem>
                  <SelectItem value="1">Shown</SelectItem>
                </SelectContent>
              </Select>
              <p className="mt-1 text-xs text-slate-500">
                EP inventory is hidden by default from hotel recommendations.
              </p>
            </div>
            <div className="mt-4">
              <Label htmlFor="global-hobse-search-enabled">HOBSE Search</Label>
              <Select
                value={settings.hobse_search_enabled === 1 ? "1" : "0"}
                onValueChange={(value) => setSettings({ ...settings, hobse_search_enabled: value === "1" ? 1 : 0 })}
              >
                <SelectTrigger id="global-hobse-search-enabled">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Enabled</SelectItem>
                  <SelectItem value="0">Disabled</SelectItem>
                </SelectContent>
              </Select>
              <p className="mt-1 text-xs text-slate-500">
                Controls HOBSE results in itinerary hotel searches. This replaces the HOBSE_SEARCH_ENABLED environment flag.
              </p>
            </div>
            <div className="mt-4">
              <Label htmlFor="global-show-hobse-ep-hotels">Show HOBSE EP Hotels</Label>
              <Select
                value={settings.show_hobse_ep_hotels === 1 ? "1" : "0"}
                onValueChange={(value) => setSettings({ ...settings, show_hobse_ep_hotels: value === "1" ? 1 : 0 })}
              >
                <SelectTrigger id="global-show-hobse-ep-hotels">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Shown</SelectItem>
                  <SelectItem value="0">Hidden</SelectItem>
                </SelectContent>
              </Select>
              <p className="mt-1 text-xs text-slate-500">
                Controls EP-only results from explicit HOBSE hotel-name searches.
              </p>
            </div>
            {canSetHotspotAi && (
              <div className="mt-4">
                <Label htmlFor="global-block-oyo-hotels">Block OYO Hotels</Label>
                <Select
                  value={settings.block_oyo_hotels ? "1" : "0"}
                  disabled={saving}
                  onValueChange={(value) => setSettings((current) => current && ({ ...current, block_oyo_hotels: value === "1" }))}
                >
                  <SelectTrigger id="global-block-oyo-hotels"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Enabled</SelectItem>
                    <SelectItem value="0">Disabled</SelectItem>
                  </SelectContent>
                </Select>
                <p className="mt-1 text-xs text-slate-500">
                  Exclude identified OYO hotels from new searches and recommendations.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-pink-600">Houseboat cities</CardTitle>
            <CardDescription>Offer a houseboat preference for overnight stays in these cities. Both property types remain available in the hotel picker.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <CitySearchSelect
              value={0}
              selectedLabel=""
              placeholder="Search cities to add"
              selectedCityIds={settings.houseboat_only_cities.map(city => city.id)}
              onSelect={city => setSettings(previous => previous && ({
                ...previous,
                houseboat_only_cities: [...previous.houseboat_only_cities, city],
              }))}
            />
            <div className="flex flex-wrap gap-2">
              {settings.houseboat_only_cities.map(city => (
                <span key={city.id} className="inline-flex items-center gap-2 rounded-full bg-muted py-1 pl-3 pr-1 text-sm">
                  {[city.name, city.stateName].filter(Boolean).join(", ")}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 rounded-full"
                    aria-label={`Remove ${city.name}`}
                    onClick={() => setSettings(previous => previous && ({
                      ...previous,
                      houseboat_only_cities: previous.houseboat_only_cities.filter(selected => selected.id !== city.id),
                    }))}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </span>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* VSR meal-plan fallback */}
        <Card>
          <CardHeader>
            <CardTitle className="text-pink-600">VSR Meal Plan Fallback</CardTitle>
            <CardDescription>
              When CP or MAP is requested but VSR returns EP, add breakfast and, for MAP, the configured dinner supplement. Existing CP-to-MAP/AP rates remain unchanged.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <Label htmlFor="global-tbo-map-fallback-enabled">Fallback Status</Label>
              <Select
                value={settings.tbo_map_fallback_enabled === 1 ? "1" : "0"}
                onValueChange={(value) => setSettings({ ...settings, tbo_map_fallback_enabled: value === "1" ? 1 : 0 })}
              >
                <SelectTrigger id="global-tbo-map-fallback-enabled">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Enabled</SelectItem>
                  <SelectItem value="0">Disabled</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="global-vsr-map-breakfast">Breakfast (₹ per guest / night)</Label>
              <Input
                id="global-vsr-map-breakfast"
                type="number"
                min={0}
                step="0.01"
                value={settings.tbo_map_breakfast_rate}
                onChange={(e) => setSettings({ ...settings, tbo_map_breakfast_rate: Math.max(0, Number(e.target.value) || 0) })}
              />
              <p className="mt-1 text-xs text-slate-500">Default: ₹400 per guest per night. Used only for VSR EP-to-CP/MAP fallback.</p>
            </div>
            <div>
              <Label htmlFor="global-tbo-map-dinner-3">3-Star Dinner (₹)</Label>
              <Input
                id="global-tbo-map-dinner-3"
                type="number"
                min={0}
                step="0.01"
                value={settings.tbo_map_dinner_rate_3_star}
                onChange={(e) => setSettings({ ...settings, tbo_map_dinner_rate_3_star: Math.max(0, Number(e.target.value) || 0) })}
              />
            </div>
            <div>
              <Label htmlFor="global-tbo-map-dinner-4">4-Star Dinner (₹)</Label>
              <Input
                id="global-tbo-map-dinner-4"
                type="number"
                min={0}
                step="0.01"
                value={settings.tbo_map_dinner_rate_4_star}
                onChange={(e) => setSettings({ ...settings, tbo_map_dinner_rate_4_star: Math.max(0, Number(e.target.value) || 0) })}
              />
            </div>
            <div>
              <Label htmlFor="global-tbo-map-dinner-5">5-Star Dinner (₹)</Label>
              <Input
                id="global-tbo-map-dinner-5"
                type="number"
                min={0}
                step="0.01"
                value={settings.tbo_map_dinner_rate_5_star}
                onChange={(e) => setSettings({ ...settings, tbo_map_dinner_rate_5_star: Math.max(0, Number(e.target.value) || 0) })}
              />
            </div>
            <div>
              <Label htmlFor="global-tbo-map-lunch-3">3-Star Lunch (₹)</Label>
              <Input
                id="global-tbo-map-lunch-3"
                type="number"
                min={0}
                step="0.01"
                value={settings.tbo_map_lunch_rate_3_star}
                onChange={(e) => setSettings({ ...settings, tbo_map_lunch_rate_3_star: Math.max(0, Number(e.target.value) || 0) })}
              />
            </div>
            <div>
              <Label htmlFor="global-tbo-map-lunch-4">4-Star Lunch (₹)</Label>
              <Input
                id="global-tbo-map-lunch-4"
                type="number"
                min={0}
                step="0.01"
                value={settings.tbo_map_lunch_rate_4_star}
                onChange={(e) => setSettings({ ...settings, tbo_map_lunch_rate_4_star: Math.max(0, Number(e.target.value) || 0) })}
              />
            </div>
            <div>
              <Label htmlFor="global-tbo-map-lunch-5">5-Star Lunch (₹)</Label>
              <Input
                id="global-tbo-map-lunch-5"
                type="number"
                min={0}
                step="0.01"
                value={settings.tbo_map_lunch_rate_5_star}
                onChange={(e) => setSettings({ ...settings, tbo_map_lunch_rate_5_star: Math.max(0, Number(e.target.value) || 0) })}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-pink-600">Hotel Blocking</CardTitle>
          <CardDescription>
              Configure check-in lead-time bands, maximum hold duration, and payment reminders. Days 0–2 require immediate payment.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <Label htmlFor="global-tbo-hold-lcd-buffer-days">TBO cancellation deadline buffer (days)</Label>
              <Input
                id="global-tbo-hold-lcd-buffer-days"
                type="number"
                min={0}
                step="1"
                value={settings.tbo_hold_lcd_buffer_days}
                onChange={(e) => setSettings({ ...settings, tbo_hold_lcd_buffer_days: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })}
              />
              <p className="mt-1 text-xs text-slate-500">Default: 1 day. VSR hold requires a refundable rate whose cancellation deadline meets this buffer.</p>
            </div>
            <div>
              <Label htmlFor="global-hotel-choose-rate-reuse">Reuse checked hotel rates (minutes)</Label>
              <Input
                id="global-hotel-choose-rate-reuse"
                type="number"
                min={0}
                max={1440}
                step="1"
                value={settings.hotel_choose_rate_reuse_minutes}
                onChange={(event) => setSettings({ ...settings, hotel_choose_rate_reuse_minutes: Math.min(1440, Math.max(0, Math.trunc(Number(event.target.value) || 0))) })}
              />
              <p className="mt-1 text-xs text-slate-500">Applies to Choose on hotel cards. Use 0 to check each time.</p>
            </div>
            <div>
              <Label htmlFor="global-hotel-hold-no-block-hours">No hold within (hours)</Label>
              <Input
                id="global-hotel-hold-no-block-hours"
                type="number"
                min={0}
                step="1"
                value={settings.hotel_hold_no_block_before_hours}
                onChange={(e) => setSettings({ ...settings, hotel_hold_no_block_before_hours: Math.max(0, Number(e.target.value) || 0) })}
              />
              <p className="mt-1 text-xs text-slate-500">Shared rolling cutoff for all hotel providers. Requests at or inside this window require immediate payment.</p>
            </div>
            <div>
              <Label htmlFor="global-hotel-hold-min-days">First lead day for duration bands</Label>
              <Input
                id="global-hotel-hold-min-days"
                type="number"
                min={1}
                step="1"
                value={settings.hotel_hold_min_lead_days}
                onChange={(e) => setSettings({ ...settings, hotel_hold_min_lead_days: Math.max(1, Math.trunc(Number(e.target.value) || 1)) })}
              />
              <p className="mt-1 text-xs text-slate-500">Calendar-day bands choose the hold duration; the rolling cutoff above decides whether a hold is allowed.</p>
            </div>
            <div>
              <Label htmlFor="global-hotel-hold-short-days">Short hold band ends at (days)</Label>
              <Input
                id="global-hotel-hold-short-days"
                type="number"
                min={0}
                step="1"
                value={settings.hotel_hold_short_lead_days}
                onChange={(e) => setSettings({ ...settings, hotel_hold_short_lead_days: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })}
              />
            </div>
            <div>
              <Label htmlFor="global-hotel-hold-medium-days">16–30 day band ends at (days)</Label>
              <Input
                id="global-hotel-hold-medium-days"
                type="number"
                min={0}
                step="1"
                value={settings.hotel_hold_medium_lead_days}
                onChange={(e) => setSettings({ ...settings, hotel_hold_medium_lead_days: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })}
              />
            </div>
            <div>
              <Label htmlFor="global-hotel-hold-long-days">31–60 day band ends at (days)</Label>
              <Input
                id="global-hotel-hold-long-days"
                type="number"
                min={1}
                step="1"
                value={settings.hotel_hold_long_lead_days}
                onChange={(e) => setSettings({ ...settings, hotel_hold_long_lead_days: Math.max(1, Math.trunc(Number(e.target.value) || 1)) })}
              />
            </div>
            <div>
              <Label htmlFor="global-hotel-hold-short-hours">Hold duration: 3–15 day band (hours)</Label>
              <Input
                id="global-hotel-hold-short-hours"
                type="number"
                min={0}
                step="0.5"
                value={settings.hotel_hold_short_duration_hours}
                onChange={(e) => setSettings({ ...settings, hotel_hold_short_duration_hours: Math.max(0, Number(e.target.value) || 0) })}
              />
            </div>
            <div>
              <Label htmlFor="global-hotel-hold-medium-hours">Hold duration: 16–30 day band (hours)</Label>
              <Input
                id="global-hotel-hold-medium-hours"
                type="number"
                min={0}
                step="0.5"
                value={settings.hotel_hold_medium_duration_hours}
                onChange={(e) => setSettings({ ...settings, hotel_hold_medium_duration_hours: Math.max(0, Number(e.target.value) || 0) })}
              />
            </div>
            <div>
              <Label htmlFor="global-hotel-hold-long-hours">Hold duration: 31–60 day band (hours)</Label>
              <Input
                id="global-hotel-hold-long-hours"
                type="number"
                min={0}
                step="0.5"
                value={settings.hotel_hold_long_duration_hours}
                onChange={(e) => setSettings({ ...settings, hotel_hold_long_duration_hours: Math.max(0, Number(e.target.value) || 0) })}
              />
            </div>
            <div>
              <Label htmlFor="global-hotel-hold-extended-hours">Hold duration: 61+ day band (hours)</Label>
              <Input
                id="global-hotel-hold-extended-hours"
                type="number"
                min={0.01}
                step="0.5"
                value={settings.hotel_hold_extended_duration_hours}
                onChange={(e) => setSettings({ ...settings, hotel_hold_extended_duration_hours: Math.max(0, Number(e.target.value) || 0) })}
              />
            </div>
            <div className="md:col-span-3 rounded-lg border border-pink-100 bg-pink-50/40 px-4 py-3 text-xs text-slate-600">
              Effective policy: no hold at or within {settings.hotel_hold_no_block_before_hours} hours of check-in · {settings.hotel_hold_min_lead_days}–{settings.hotel_hold_short_lead_days} days: {formatHoldDuration(settings.hotel_hold_short_duration_hours)} · {settings.hotel_hold_short_lead_days + 1}–{settings.hotel_hold_medium_lead_days} days: {formatHoldDuration(settings.hotel_hold_medium_duration_hours)} · {settings.hotel_hold_medium_lead_days + 1}–{settings.hotel_hold_long_lead_days} days: {formatHoldDuration(settings.hotel_hold_long_duration_hours)} · {settings.hotel_hold_long_lead_days + 1}+ days: {formatHoldDuration(settings.hotel_hold_extended_duration_hours)}.
            </div>
            <div className="md:col-span-3 border-t border-slate-100 pt-4">
              <h3 className="text-sm font-semibold text-slate-800">Automated Payment Reminders</h3>
              <p className="mt-1 text-xs text-slate-500">Milestones are hours remaining at send time. Use comma-separated values, for example 6, 3, 0.25.</p>
            </div>
            <div>
              <Label htmlFor="global-hotel-hold-reminders-enabled">Reminders</Label>
              <Select value={String(settings.hotel_hold_reminders_enabled)} onValueChange={(value) => setSettings({ ...settings, hotel_hold_reminders_enabled: value === "1" ? 1 : 0 })}>
                <SelectTrigger id="global-hotel-hold-reminders-enabled"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="1">Enabled</SelectItem><SelectItem value="0">Disabled</SelectItem></SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="global-hotel-hold-reminder-email-enabled">Reminder emails</Label>
              <Select value={String(settings.hotel_hold_reminder_email_enabled)} onValueChange={(value) => setSettings({ ...settings, hotel_hold_reminder_email_enabled: value === "1" ? 1 : 0 })}>
                <SelectTrigger id="global-hotel-hold-reminder-email-enabled"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="1">Enabled</SelectItem><SelectItem value="0">Disabled</SelectItem></SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="global-hotel-hold-final-reminder-minutes">Final reminder lead (minutes)</Label>
              <Input id="global-hotel-hold-final-reminder-minutes" type="number" min={1} step="1" value={settings.hotel_hold_final_reminder_minutes} onChange={(e) => setSettings({ ...settings, hotel_hold_final_reminder_minutes: Math.max(1, Math.trunc(Number(e.target.value) || 1)) })} />
            </div>
            {(["4", "12", "48", "240"] as const).map((band) => (
              <div key={`hold-reminders-${band}`}>
                <Label htmlFor={`global-hotel-hold-reminders-${band}`}>{band === "240" ? "10-day hold" : `${band}-hour hold`} reminders (hours remaining)</Label>
                <Input
                  id={`global-hotel-hold-reminders-${band}`}
                  type="text"
                  value={getHoldReminderHours(settings.hotel_hold_reminder_milestones, band)}
                  onChange={(e) => setSettings({ ...settings, hotel_hold_reminder_milestones: updateHoldReminderHours(settings.hotel_hold_reminder_milestones, band, e.target.value) })}
                />
              </div>
            ))}
            <div className="md:col-span-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              Reminder milestones are configurable for each duration band. The final reminder is sent at the configured lead time when that hold is still active and unpaid.
            </div>
          </CardContent>
        </Card>

        {canSetHotspotAi && <WholeTripSettings />}
        {canSetHotspotAi && <Card>
          <CardHeader>
            <CardTitle className="text-pink-600">Automatic Hotspot Selection</CardTitle>
            <CardDescription>
              Choose how DVi automatically selects hotspots for quotations.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Label htmlFor="global-automatic-hotspot-ai">Automatic AI improvement</Label>
            <Select
              value={settings.automatic_hotspot_ai_enabled ? "on" : "off"}
              onValueChange={(value) => setSettings({ ...settings, automatic_hotspot_ai_enabled: value === "on" })}
              disabled={saving}
            >
              <SelectTrigger id="global-automatic-hotspot-ai" className="mt-1 max-w-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="off">Off</SelectItem>
                <SelectItem value="on">On</SelectItem>
              </SelectContent>
            </Select>
            <p className="mt-2 text-xs text-slate-500">
              Off uses the original DVi selector. On allows AI improvements and eligible saved sightseeing templates.
            </p>
          </CardContent>
        </Card>}

        <Card>
          <CardHeader>
            <CardTitle className="text-pink-600">Same-City Hotspot Scheduling</CardTitle>
            <CardDescription>
              Gradually unlock city-local automatic hotspots across a continuous multi-day stay. Manual, via-route, and intercity selections are unchanged.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div>
              <Label htmlFor="global-same-city-rank-enabled">Dynamic priority policy</Label>
              <Select
                value={String(settings.same_city_hotspot_rank_enabled)}
                onValueChange={(value) => setSettings({ ...settings, same_city_hotspot_rank_enabled: value === "1" ? 1 : 0 })}
              >
                <SelectTrigger id="global-same-city-rank-enabled"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Enabled</SelectItem>
                  <SelectItem value="0">Disabled</SelectItem>
                </SelectContent>
              </Select>
              <p className="mt-1 text-xs text-slate-500">Disabled by default for legacy-safe rollout.</p>
            </div>
            <div>
              <Label htmlFor="global-same-city-max-rank">Maximum priority</Label>
              <Input
                id="global-same-city-max-rank"
                type="number"
                min={1}
                step="1"
                value={settings.same_city_hotspot_max_rank}
                onChange={(e) => setSettings({ ...settings, same_city_hotspot_max_rank: Math.max(1, Math.trunc(Number(e.target.value) || 1)) })}
              />
              <p className="mt-1 text-xs text-slate-500">Only priorities up to this value enter the city-local pool.</p>
            </div>
            <div>
              <Label htmlFor="global-same-city-base-increment">Base increment</Label>
              <Input
                id="global-same-city-base-increment"
                type="number"
                min={1}
                step="1"
                value={settings.same_city_hotspot_base_increment}
                onChange={(e) => setSettings({ ...settings, same_city_hotspot_base_increment: Math.max(1, Math.trunc(Number(e.target.value) || 1)) })}
              />
              <p className="mt-1 text-xs text-slate-500">Scaled against the effective city pool.</p>
            </div>
            <div>
              <Label htmlFor="global-same-city-distribution-mode">Distribution mode</Label>
              <Select
                value={settings.same_city_hotspot_distribution_mode || "BALANCED"}
                onValueChange={(value) => setSettings({ ...settings, same_city_hotspot_distribution_mode: value })}
              >
                <SelectTrigger id="global-same-city-distribution-mode"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="BALANCED">Balanced</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="md:col-span-4 rounded-lg border border-pink-100 bg-pink-50/40 px-4 py-3 text-xs text-slate-600">
              {settings.same_city_hotspot_base_increment > settings.same_city_hotspot_max_rank ? (
                <span className="font-medium text-red-600">Base increment cannot exceed maximum priority.</span>
              ) : (
                <>
                  Preview: 15 city-local hotspots → {buildSameCityPreviewStages(15, settings.same_city_hotspot_max_rank, settings.same_city_hotspot_base_increment).map((limit, index) => `day ${index + 1} up to ${limit}`).join(" · ")}.
                  <br />
                  25 city-local hotspots → {buildSameCityPreviewStages(25, settings.same_city_hotspot_max_rank, settings.same_city_hotspot_base_increment).map((limit, index) => `day ${index + 1} up to ${limit}`).join(" · ")}. Eligibility is still checked by the existing route/time feasibility engine.
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Extra Occupancy */}
        <Card>
          <CardHeader>
            <CardTitle className="text-pink-600">Extra Occupancy</CardTitle>
            <CardDescription>(rate calculated as a percentage of the room tariff - applicable for Extra Bed, Child with Bed, or Child without Bed)</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label>Extrabed Rate Percentage *</Label>
              <Input
                type="number"
                value={settings.extrabed_rate_percentage || 0}
                onChange={(e) => setSettings({ ...settings, extrabed_rate_percentage: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>Child With Bed Rate Percentage *</Label>
              <Input
                type="number"
                value={settings.childwithbed_rate_percentage || 0}
                onChange={(e) => setSettings({ ...settings, childwithbed_rate_percentage: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>Child No Bed Rate Percentage *</Label>
              <Input
                type="number"
                value={settings.child_nobed_rate_percentage || 0}
                onChange={(e) => setSettings({ ...settings, child_nobed_rate_percentage: Number(e.target.value) })}
              />
            </div>
          </CardContent>
        </Card>

        {/* DVI margin configuration: saved separately, not yet active in quotation pricing. */}
        <Card>
          <CardContent className="pt-6 space-y-3">
            {settings.dvi_service_margin_config === undefined && <p className="mb-3 text-sm text-amber-700" role="status">The backend does not expose date-wise margin storage yet. Apply the local migration and restart the updated backend before saving.</p>}
            <DateMarginRules category="Hotel" rules={(settings.dvi_service_margin_config ?? emptyServiceMarginConfig()).hotelRules}
              defaultRate={{ percentage: settings.hotel_margin_in_percentage, gstIncluded: settings.hotel_margin_gst_type, gstPercentage: settings.hotel_margin_gst_percentage }}
              disabled={!canSetHotspotAi || saving || settings.dvi_service_margin_config === undefined}
              onEditingChange={setHotelMarginEditing}
              onChange={hotelRules => setSettings(current => current && ({ ...current, dvi_service_margin_config: { ...(current.dvi_service_margin_config ?? emptyServiceMarginConfig()), hotelRules } }))}/>
          </CardContent>
        </Card>
        <TransportMarginCard config={settings.dvi_service_margin_config ?? emptyServiceMarginConfig()}
          disabled={!canSetHotspotAi || saving || settings.dvi_service_margin_config === undefined}
          onEditingChange={setTransportMarginEditing}
          onChange={dvi_service_margin_config => setSettings(current => current && ({ ...current, dvi_service_margin_config }))}/>

        {/* Itinerary Distance */}
        <Card>
          <CardHeader>
            <CardTitle className="text-pink-600">Itinerary Distance</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label>Distance Limit (Between Locations) *</Label>
              <Input
                type="number"
                value={settings.itinerary_distance_limit || 600}
                onChange={(e) => setSettings({ ...settings, itinerary_distance_limit: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>Allowed KM (Per Day) *</Label>
              <Input
                type="number"
                value={settings.allowed_km_per_day || 450}
                onChange={(e) => setSettings({ ...settings, allowed_km_per_day: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>Common Buffer Time *</Label>
              <Input
                type="time"
                ref={commonBufferTimeRef}
                defaultValue={settings.common_buffer_time || "01:00"}
                onChange={(e) => setSettings({ ...settings, common_buffer_time: e.target.value })}
              />
            </div>
          </CardContent>
        </Card>

        {/* Site Seeing KM Limit Restriction */}
        <Card>
          <CardHeader>
            <CardTitle className="text-pink-600">Site Seeing KM Limit Restriction</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="max-w-xs">
              <Label>Distance Limit (Between Locations) *</Label>
              <Input
                type="number"
                value={settings.site_seeing_km_limit || 25}
                onChange={(e) => setSettings({ ...settings, site_seeing_km_limit: Number(e.target.value) })}
              />
            </div>
          </CardContent>
        </Card>

        {/* Itinerary Travel Buffer Time */}
        <Card>
          <CardHeader>
            <CardTitle className="text-pink-600">Itinerary Travel Buffer Time</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label>Flight Buffer Time *</Label>
              <Input
                type="time"
                ref={flightBufferTimeRef}
                defaultValue={settings.flight_buffer_time || "02:00"}
                onChange={(e) => setSettings({ ...settings, flight_buffer_time: e.target.value })}
              />
            </div>
            <div>
              <Label>Train Buffer Time *</Label>
              <Input
                type="time"
                ref={trainBufferTimeRef}
                defaultValue={settings.train_buffer_time || "01:00"}
                onChange={(e) => setSettings({ ...settings, train_buffer_time: e.target.value })}
              />
            </div>
            <div>
              <Label>Road Buffer Time *</Label>
              <Input
                type="time"
                ref={roadBufferTimeRef}
                defaultValue={settings.road_buffer_time || "01:00"}
                onChange={(e) => setSettings({ ...settings, road_buffer_time: e.target.value })}
              />
            </div>
          </CardContent>
        </Card>

        {/* Itinerary Customize Text */}
        <Card>
          <CardHeader>
            <CardTitle className="text-pink-600">Itinerary Customize Text</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Journey Start *</Label>
                <Input
                  value={settings.journey_start_text || ""}
                  onChange={(e) => setSettings({ ...settings, journey_start_text: e.target.value })}
                  placeholder="Start you Journey"
                />
              </div>
              <div>
                <Label>In-Between Day Start (Including Last Day) *</Label>
                <Input
                  value={settings.between_day_start_text || ""}
                  onChange={(e) => setSettings({ ...settings, between_day_start_text: e.target.value })}
                  placeholder="Start Your Day"
                />
              </div>
              <div>
                <Label>In-Between Day End (Including Last Day) *</Label>
                <Input
                  value={settings.between_day_end_text || ""}
                  onChange={(e) => setSettings({ ...settings, between_day_end_text: e.target.value })}
                  placeholder="Return to Origin and Relax"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Hotel Terms and Condition *</Label>
                <Suspense fallback={<div className="h-48 border rounded bg-gray-50 animate-pulse" />}>
                  <RichTextEditor
                    value={settings.hotel_terms_condition || ""}
                    onChange={(value) => setSettings({ ...settings, hotel_terms_condition: value })}
                    placeholder="Enter hotel terms and conditions..."
                  />
                </Suspense>
              </div>
              <div className="space-y-2">
                <Label>Vehicle Terms and Condition *</Label>
                <Suspense fallback={<div className="h-48 border rounded bg-gray-50 animate-pulse" />}>
                  <RichTextEditor
                    value={settings.vehicle_terms_condition || ""}
                    onChange={(value) => setSettings({ ...settings, vehicle_terms_condition: value })}
                    placeholder="Enter vehicle terms and conditions..."
                  />
                </Suspense>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Hotel Voucher Terms and Condition *</Label>
                <Suspense fallback={<div className="h-48 border rounded bg-gray-50 animate-pulse" />}>
                  <RichTextEditor
                    value={settings.hotel_voucher_terms || ""}
                    onChange={(value) => setSettings({ ...settings, hotel_voucher_terms: value })}
                    placeholder="Enter hotel voucher terms and conditions..."
                  />
                </Suspense>
              </div>
            <div className="space-y-2">
  <Label>Vehicle Voucher Terms and Condition *</Label>

  <Suspense fallback={<div className="h-48 border rounded bg-gray-50 animate-pulse" />}>
    <RichTextEditor
      value={settings.vehicle_voucher_terms || ""}
      onChange={(value) =>
        setSettings({
          ...settings,
          vehicle_voucher_terms: value,
        })
      }
      placeholder="Enter vehicle voucher terms and cancellation policy..."
    />
  </Suspense>

  <p className="text-xs text-slate-500">
    Add a "Cancellation Policy:" heading at the end
    of the terms, followed by the cancellation rules.
    This policy will appear in the Transport Voucher PDF.
  </p>
</div>
            </div>
          </CardContent>
        </Card>

        {/* Itinerary Travel Speed */}
        <Card>
          <CardHeader>
            <CardTitle className="text-pink-600">Itinerary Travel Speed</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>Local travel speed limit (KM/Hr) *</Label>
              <Input
                type="number"
                value={settings.local_travel_speed_limit || 40}
                onChange={(e) => setSettings({ ...settings, local_travel_speed_limit: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>Outstation travel speed limit (KM/Hr) *</Label>
              <Input
                type="number"
                value={settings.outstation_travel_speed_limit || 60}
                onChange={(e) => setSettings({ ...settings, outstation_travel_speed_limit: Number(e.target.value) })}
              />
            </div>
          </CardContent>
        </Card>

        {/* Itinerary Additional Margin Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="text-pink-600">
              Itinerary Additional Margin Settings
            </CardTitle>

           <CardDescription>
  Configure the default short-itinerary margin
  and vendor-specific extra margin rules.
</CardDescription>
          </CardHeader>

          <CardContent className="space-y-6">
            {/* Default additional margin */}
            <div>
              <h3 className="mb-3 text-sm font-semibold">
                Default Rule
              </h3>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <Label>
                    Additional Margin Percentage *
                  </Label>

                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    value={
                      settings.additional_margin_percentage ??
                      10
                    }
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        additional_margin_percentage:
                          Number(e.target.value),
                      })
                    }
                  />
                </div>

                <div>
                  <Label>
                    Additional Margin Applicable Day
                    Limit (Days) *
                  </Label>

                  <Input
                    type="number"
                    min={0}
                    value={
                      settings.additional_margin_day_limit ??
                      3
                    }
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        additional_margin_day_limit:
                          Number(e.target.value),
                      })
                    }
                  />
                </div>
              </div>
            </div>

            {/* Destination rules */}
            <div className="border-t pt-5">
              <div className="mb-4">
              <h3 className="text-sm font-semibold">
  Vendor Specific Extra Margin Rules
</h3>

<p className="mt-1 text-sm text-muted-foreground">
  Apply a percentage or fixed hike based
  on selected vendors and number of nights.
</p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
               <div className="md:col-span-2 lg:col-span-2">
  <Label>Vendors *</Label>

  <div className="mt-2">
    <VendorMultiSelect
      options={vendors}
      value={ruleForm.vendor_ids}
      search={vendorSearch}
      onSearchChange={setVendorSearch}
      onChange={(vendorIds) =>
        setRuleForm((current) => ({
          ...current,
          vendor_ids: vendorIds,
        }))
      }
    />
  </div>
</div>
                <div>
                  <Label>Minimum Nights *</Label>

                  <Input
                    type="number"
                    min={1}
                    value={ruleForm.min_nights}
                    onChange={(e) =>
                      setRuleForm({
                        ...ruleForm,
                        min_nights:
                          Number(e.target.value),
                      })
                    }
                  />
                </div>

                <div>
                  <Label>Maximum Nights *</Label>

                  <Input
                    type="number"
                    min={1}
                    value={ruleForm.max_nights}
                    onChange={(e) =>
                      setRuleForm({
                        ...ruleForm,
                        max_nights:
                          Number(e.target.value),
                      })
                    }
                  />
                </div>

                <div>
                  <Label>Hike Type *</Label>

                  <Select
                    value={ruleForm.adjustment_type}
                    onValueChange={(
                      value:
                        | "percentage"
                        | "fixed_amount",
                    ) =>
                      setRuleForm({
                        ...ruleForm,
                        adjustment_type: value,
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>

                    <SelectContent>
                      <SelectItem value="percentage">
                        Percentage
                      </SelectItem>

                      <SelectItem value="fixed_amount">
                        Fixed Amount
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>
                    {ruleForm.adjustment_type ===
                    "percentage"
                      ? "Hike Percentage *"
                      : "Hike Amount (₹) *"}
                  </Label>

                  <Input
                    type="number"
                    min={0}
                    step={
                      ruleForm.adjustment_type ===
                      "percentage"
                        ? "0.01"
                        : "1"
                    }
                    value={ruleForm.adjustment_value}
                    onChange={(e) =>
                      setRuleForm({
                        ...ruleForm,
                        adjustment_value:
                          Number(e.target.value),
                      })
                    }
                  />
                </div>

                <div>
                  <Label>Application Mode *</Label>

                  <Select
                    value={ruleForm.application_mode}
                    onValueChange={(
                      value: "add" | "override",
                    ) =>
                      setRuleForm({
                        ...ruleForm,
                        application_mode: value,
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>

                    <SelectContent>
                      <SelectItem value="override">
                        Override Default
                      </SelectItem>

                      <SelectItem value="add">
                        Add on Top
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Status *</Label>

                  <Select
                    value={String(ruleForm.status)}
                    onValueChange={(value) =>
                      setRuleForm({
                        ...ruleForm,
                        status:
                          Number(value) === 0
                            ? 0
                            : 1,
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>

                    <SelectContent>
                      <SelectItem value="1">
                        Active
                      </SelectItem>

                      <SelectItem value="0">
                        Inactive
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Priority</Label>

                  <Input
                    type="number"
                    min={0}
                    value={ruleForm.priority}
                    onChange={(e) =>
                      setRuleForm({
                        ...ruleForm,
                        priority:
                          Number(e.target.value),
                      })
                    }
                  />
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                <Button
                  type="button"
                  onClick={
                    handleSaveExtraMarginRule
                  }
                  disabled={ruleSaving}
                >
                  {ruleSaving
                    ? "Saving..."
                    : editingRuleId
                      ? "Update Rule"
                      : "Add Extra Margin Rule"}
                </Button>

                {editingRuleId && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={
                      resetExtraMarginRuleForm
                    }
                  >
                    Cancel
                  </Button>
                )}
              </div>

              <div className="mt-6 overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50">
                   <tr>
  <th className="p-3 text-left">
    Vendors
  </th>

  <th className="p-3 text-left">
    Nights
  </th>

  <th className="p-3 text-left">
    Hike
  </th>

  <th className="p-3 text-left">
    Mode
  </th>

  <th className="p-3 text-left">
    Priority
  </th>

  <th className="p-3 text-left">
    Status
  </th>

  <th className="p-3 text-left">
    Action
  </th>
</tr>
                  </thead>

                  <tbody>
                    {extraMarginRules.length === 0 ? (
                     <tr>
  <td
    colSpan={7}
    className="p-4 text-center text-muted-foreground"
  >
    No vendor specific extra
    margin rules configured.
  </td>
</tr>
                    ) : (
                     extraMarginRules.map((rule) => (
  <tr
    key={rule.rule_id}
    className="border-t"
  >
    <td className="p-3">
      {rule.vendors.length
        ? rule.vendors
            .map(
              (vendor) =>
                vendor.vendor_name,
            )
            .join(", ")
        : rule.vendor_ids.length
          ? rule.vendor_ids
              .map(
                (vendorId) =>
                  `Vendor #${vendorId}`,
              )
              .join(", ")
          : "—"}
    </td>

    <td className="p-3">
      {rule.min_nights ===
      rule.max_nights
        ? `${rule.min_nights} Night`
        : `${rule.min_nights}-${rule.max_nights} Nights`}
    </td>

    <td className="p-3 font-medium">
      {rule.adjustment_type ===
      "percentage"
        ? `${rule.adjustment_value}%`
        : `₹${Number(
            rule.adjustment_value,
          ).toLocaleString(
            "en-IN",
          )}`}
    </td>

    <td className="p-3">
      {rule.application_mode ===
      "add"
        ? "Add"
        : "Override"}
    </td>

    <td className="p-3">
      {rule.priority}
    </td>

    <td className="p-3">
      {rule.status === 1
        ? "Active"
        : "Inactive"}
    </td>

    <td className="p-3">
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() =>
            handleEditExtraMarginRule(
              rule,
            )
          }
        >
          Edit
        </Button>

        <Button
          type="button"
          size="sm"
          variant="destructive"
          onClick={() =>
            void handleDeleteExtraMarginRule(
              rule.rule_id,
            )
          }
        >
          Delete
        </Button>
      </div>
    </td>
  </tr>
))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Agent Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="text-pink-600">Agent Settings</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="max-w-xs">
              <Label>Referral Bonus Credit *</Label>
              <Input
                type="number"
                value={settings.referral_bonus_credit || 20}
                onChange={(e) => setSettings({ ...settings, referral_bonus_credit: Number(e.target.value) })}
              />
            </div>
          </CardContent>
        </Card>

        {/* Site Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="text-pink-600">Site Settings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Site Title *</Label>
                <Input
                  value={settings.site_title || ""}
                  onChange={(e) => setSettings({ ...settings, site_title: e.target.value })}
                />
              </div>
              <div>
                <Label>Company Name *</Label>
                <Input
                  value={settings.company_name || ""}
                  onChange={(e) => setSettings({ ...settings, company_name: e.target.value })}
                />
              </div>
              <div>
                <Label>Address *</Label>
                <Input
                  value={settings.address || ""}
                  onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Pincode *</Label>
                <Input
                  value={settings.pincode || ""}
                  onChange={(e) => setSettings({ ...settings, pincode: e.target.value })}
                />
              </div>
              <div>
                <Label>GSTIN No. *</Label>
                <Input
                  value={settings.gstin_no || ""}
                  onChange={(e) => setSettings({ ...settings, gstin_no: e.target.value })}
                />
              </div>
              <div>
                <Label>PAN No. *</Label>
                <Input
                  value={settings.pan_no || ""}
                  onChange={(e) => setSettings({ ...settings, pan_no: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Contact No. *</Label>
                <Input
                  value={settings.contact_no || ""}
                  onChange={(e) => setSettings({ ...settings, contact_no: e.target.value })}
                />
              </div>
              <div>
                <Label>Email ID *</Label>
                <Input
                  type="email"
                  value={settings.email_id || ""}
                  onChange={(e) => setSettings({ ...settings, email_id: e.target.value })}
                />
              </div>
              <div>
                <Label>CC Email ID *</Label>
                <Input
                  type="email"
                  value={settings.cc_email_id || ""}
                  onChange={(e) => setSettings({ ...settings, cc_email_id: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Hotel Voucher Default Email ID *</Label>
                <Input
                  type="email"
                  value={settings.hotel_voucher_email || ""}
                  onChange={(e) => setSettings({ ...settings, hotel_voucher_email: e.target.value })}
                />
              </div>
              <div>
                <Label>Vehicle Voucher Default Email ID *</Label>
                <Input
                  type="email"
                  value={settings.vehicle_voucher_email || ""}
                  onChange={(e) => setSettings({ ...settings, vehicle_voucher_email: e.target.value })}
                />
              </div>
              <div>
                <Label>Accounts Default Email ID *</Label>
                <Input
                  type="email"
                  value={settings.accounts_email || ""}
                  onChange={(e) => setSettings({ ...settings, accounts_email: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Hotel HSN *</Label>
                <Input
                  value={settings.hotel_hsn || ""}
                  onChange={(e) => setSettings({ ...settings, hotel_hsn: e.target.value })}
                />
              </div>
              <div>
                <Label>Vehicle HSN *</Label>
                <Input
                  value={settings.vehicle_hsn || ""}
                  onChange={(e) => setSettings({ ...settings, vehicle_hsn: e.target.value })}
                />
              </div>
              <div>
                <Label>Guide + Hotspot + Activity HSN *</Label>
                <Input
                  value={settings.guide_hotspot_activity_hsn || ""}
                  onChange={(e) => setSettings({ ...settings, guide_hotspot_activity_hsn: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Logo</Label>
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      // Handle file upload
                      console.log("File selected:", file);
                    }
                  }}
                />
                {settings.logo_path && (
                  <a
                    href={settings.logo_path}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-blue-600"
                  >
                    View
                  </a>
                )}
              </div>
              <div>
                <Label>CIN Number *</Label>
                <Input
                  value={settings.cin_number || ""}
                  onChange={(e) => setSettings({ ...settings, cin_number: e.target.value })}
                />
              </div>
              <div>
                <Label>YouTube Link *</Label>
                <Input
                  type="url"
                  value={settings.youtube_link || ""}
                  onChange={(e) => setSettings({ ...settings, youtube_link: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Facebook Link *</Label>
                <Input
                  type="url"
                  value={settings.facebook_link || ""}
                  onChange={(e) => setSettings({ ...settings, facebook_link: e.target.value })}
                />
              </div>
              <div>
                <Label>Instagram Link *</Label>
                <Input
                  type="url"
                  value={settings.instagram_link || ""}
                  onChange={(e) => setSettings({ ...settings, instagram_link: e.target.value })}
                />
              </div>
              <div>
                <Label>LinkedIn Link *</Label>
                <Input
                  type="url"
                  value={settings.linkedin_link || ""}
                  onChange={(e) => setSettings({ ...settings, linkedin_link: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label>Account Holder Name *</Label>
                <Input
                  value={settings.account_holder_name || ""}
                  onChange={(e) => setSettings({ ...settings, account_holder_name: e.target.value })}
                />
              </div>
              <div>
                <Label>Account Number *</Label>
                <Input
                  value={settings.account_number || ""}
                  onChange={(e) => setSettings({ ...settings, account_number: e.target.value })}
                />
              </div>
              <div>
                <Label>IFSC Code *</Label>
                <Input
                  value={settings.ifsc_code || ""}
                  onChange={(e) => setSettings({ ...settings, ifsc_code: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Bank Name *</Label>
                <Input
                  value={settings.bank_name || ""}
                  onChange={(e) => setSettings({ ...settings, bank_name: e.target.value })}
                />
              </div>
              <div>
                <Label>Branch Name *</Label>
                <Input
                  value={settings.branch_name || ""}
                  onChange={(e) => setSettings({ ...settings, branch_name: e.target.value })}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="fixed bottom-5 right-6 z-50">
          <Button
            onClick={handleSave}
            disabled={saving}
            className="bg-gradient-to-r from-pink-500 to-purple-600 px-6 shadow-xl hover:from-pink-600 hover:to-purple-700"
          >
            {saving ? "Updating..." : "Update"}
          </Button>
        </div>
      </div>
    </div>
  );
};
