import { createPortal } from 'react-dom';
import { getTripDuration, durationLabel, type CalendarDate } from './tripDuration';
import './TripDurationBalloons.css';

export interface TripDurationBalloonsProps {
  arrivalDate: CalendarDate;
  departureDate: CalendarDate;
}

export default function TripDurationBalloons({ arrivalDate, departureDate }: TripDurationBalloonsProps) {
  const duration = getTripDuration(arrivalDate, departureDate);
  if (!duration || typeof document === 'undefined') return null;
  const short = `${duration.nights}N/${duration.days}D`;
  return createPortal(
    <div className="dvi-floating-duration" data-dvi-trip-duration="true" role="status" aria-live="polite" aria-atomic="true">
      <span className="dvi-floating-duration__sr">{durationLabel(duration.nights, duration.days)}</span>
      <span className="dvi-floating-duration__assembly" key={duration.dateKey} aria-hidden="true">
        <span className="dvi-floating-duration__balloon">
          <span className="dvi-floating-duration__shine" />
          <span className="dvi-floating-duration__value" style={{fontSize: short.length > 9 ? '9px' : short.length > 7 ? '12px' : short.length > 5 ? '15px' : undefined}}>{short}</span>
        </span>
        <span className="dvi-floating-duration__knot" />
        <span className="dvi-floating-duration__stick" />
      </span>
    </div>, document.body
  );
}
