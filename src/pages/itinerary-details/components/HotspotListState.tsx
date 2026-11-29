import { isTravelExpertUIAccount } from "@/services/accessControl";

type HotspotListStateProps = {
  loading: boolean;
  searchQuery: string;
  hasVisibleHotspots: boolean;
  onAddHotspotFromEmptyFitHere?: () => void;
};

export function HotspotListState({
  loading,
  searchQuery,
  hasVisibleHotspots,
  onAddHotspotFromEmptyFitHere,
}: HotspotListStateProps) {
  if (loading) {
    return <p className="text-sm text-[#6c6c6c] text-center py-8">Loading available hotspots...</p>;
  }

  if (!hasVisibleHotspots) {
    return (
      <div className="py-8 text-center">
        <p className="text-sm text-[#6c6c6c]">
          {searchQuery ? "No hotspots match your search" : "No hotspots available for this location"}
        </p>
        {Boolean(searchQuery.trim()) && isTravelExpertUIAccount() && onAddHotspotFromEmptyFitHere && (
          <button
            type="button"
            onClick={onAddHotspotFromEmptyFitHere}
            className="mt-3 inline-flex items-center justify-center rounded-md border border-violet-200 bg-violet-50 px-4 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            + Add Hotspot
          </button>
        )}
      </div>
    );
  }

  return null;
}

