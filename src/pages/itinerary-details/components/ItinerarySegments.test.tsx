import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import { ItinerarySegments } from './ItinerarySegments';

it('marks saved Smart Add and legacy manual visits while leaving retained visits unmarked', () => {
  const visits = [
    { name: 'Sree Padmanabhaswamy Temple', smartAddManual: true },
    { name: 'Kuthira Maliga Palace Museum', smartAddManual: false, admissionPending: true },
    { name: 'Legacy manual visit', planOwnWay: true },
  ].map(visit => ({ ...visit, type: 'attraction', image: null }));
  render(<MemoryRouter><ItinerarySegments context={{
    day: { segments: visits }, itinerary: { planId: 45 },
    toImgSrc: () => undefined, isAttractionCoveredByGuide: () => false,
  }} /></MemoryRouter>);

  const label = 'Manually added: This stop is included in your plan.';
  const card = (name: string) => screen.getByRole('heading', { name }).closest('.dvi-timeline-content');
  expect(card('Sree Padmanabhaswamy Temple')).toHaveTextContent(label);
  expect(card('Legacy manual visit')).toHaveTextContent(label);
  expect(card('Kuthira Maliga Palace Museum')).not.toHaveTextContent(label);
  expect(card('Kuthira Maliga Palace Museum')).toHaveTextContent('Admission pending');
  expect(card('Legacy manual visit')).not.toHaveTextContent('Admission pending');
});
