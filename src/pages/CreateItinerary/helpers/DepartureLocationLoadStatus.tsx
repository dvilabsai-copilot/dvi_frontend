type Props = {
  loading: boolean;
  error: boolean;
  onRetry: () => void;
};

/** Keep master Departure options usable while source-matched locations load or fail. */
export function DepartureLocationLoadStatus({ loading, error, onRetry }: Props) {
  if (error) {
    return (
      <div role="alert" className="mt-1 flex flex-wrap items-center gap-2 text-xs text-amber-800">
        <span>Matching destinations couldn't load. Master locations are still available.</span>
        <button type="button" onClick={onRetry} className="rounded border border-amber-400 px-2 py-0.5 font-semibold hover:bg-amber-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber-700">
          Retry matching locations
        </button>
      </div>
    );
  }
  if (loading) return <p role="status" className="mt-1 text-xs text-slate-500">Loading matching destinations… Master locations remain available.</p>;
  return null;
}
