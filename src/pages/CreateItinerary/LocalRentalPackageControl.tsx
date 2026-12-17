import { useId } from "react";

export const LOCAL_RENTAL_PACKAGES = [
  { hours: 4, km: 40 },
  { hours: 8, km: 80 },
  { hours: 12, km: 120 },
] as const;

export type LocalRentalPackage =
  (typeof LOCAL_RENTAL_PACKAGES)[number];

export function isLocalRentalPackage(
  value: unknown,
): value is LocalRentalPackage {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<LocalRentalPackage>;
  return LOCAL_RENTAL_PACKAGES.some(
    (item) =>
      item.hours === candidate.hours &&
      item.km === candidate.km,
  );
}

export function LocalRentalPackageControl({
  value,
  onChange,
  disabled = false,
}: {
  value: LocalRentalPackage | null;
  onChange: (value: LocalRentalPackage) => void;
  disabled?: boolean;
}) {
  const groupId = useId();

  return (
    <fieldset
      disabled={disabled}
      className="dvi-local-rental-package min-w-0 rounded-lg border p-3"
    >
      <legend className="px-2 text-sm font-medium">
        Local Rental Package
      </legend>

      <div className="flex flex-wrap gap-2">
        {LOCAL_RENTAL_PACKAGES.map((item) => {
          const selected =
            value?.hours === item.hours &&
            value?.km === item.km;

          return (
            <label
              key={item.hours}
              className={
                "flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm " +
                (selected
                  ? "border-blue-600 bg-blue-50 text-blue-700"
                  : "border-gray-200")
              }
            >
              <input
                type="radio"
                name={groupId}
                checked={selected}
                onChange={() => onChange(item)}
              />
              <span>
                {item.hours} Hrs / {item.km} KM
              </span>
            </label>
          );
        })}
      </div>

      {!isLocalRentalPackage(value) && (
        <p className="mt-2 text-xs text-amber-700">
          Select a Local rental package to continue.
        </p>
      )}
    </fieldset>
  );
}