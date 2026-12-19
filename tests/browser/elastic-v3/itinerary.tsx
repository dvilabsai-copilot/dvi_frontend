import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ItineraryDetails from '@/pages/ItineraryDetails';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/index.css';

const quote = new URLSearchParams(location.search).get('quote');
createRoot(document.getElementById('app')!).render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={['/itinerary-details/' + quote]}>
      <Routes><Route path="/itinerary-details/:id" element={<ItineraryDetails/>}/></Routes>
    </MemoryRouter>
  </QueryClientProvider>
);
