import { BedDouble, CarFront } from "lucide-react";

interface Props {
  preference?: number;
}

export function ItineraryTypeBadge({
  preference,
}: Props) {
  const type = Number(preference);

  if (type === 1) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-green-50 px-1.5 py-0.5 text-[11px] font-medium text-green-700">
        <BedDouble className="h-3 w-3 shrink-0" />
        Hotel Only
      </span>
    );
  }

  if (type === 2) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-700">
        <CarFront className="h-3 w-3 shrink-0" />
        Transport Only
      </span>
    );
  }

  if (type === 3) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-purple-50 px-1.5 py-0.5 text-[11px] font-medium text-purple-700">
        <BedDouble className="h-3 w-3 shrink-0" />
        <CarFront className="h-3 w-3 shrink-0" />
        Hotel + Transport
      </span>
    );
  }

  return (
    <span className="text-[11px] text-gray-500">
      Type unavailable
    </span>
  );
}