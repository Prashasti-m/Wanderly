import React, { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import PublicLayout from '../layouts/PublicLayout';
import DuskScene from '../features/landing/DuskScene';
import DayScene from '../features/landing/DayScene';
import HeroScene from '../features/landing/HeroScene';
import PlaceGallery from '../features/landing/PlaceGallery';
import SectionRail from '../features/landing/SectionRail';
import StatementScene from '../features/landing/StatementScene';
import TripStack from '../features/landing/TripStack';
import { POPULAR_DESTINATIONS } from '../data/mockData';

const FEATURED_IDS = [
  'dest-manali',
  'dest-amritsar',
  'dest-kerala',
  'dest-mumbai',
  'dest-goa',
  'dest-kashmir',
  'dest-pondicherry',
  'dest-delhi',
];
const FEATURED = FEATURED_IDS.map((id) => POPULAR_DESTINATIONS.find((place) => place.id === id)).filter(Boolean);

export default function LandingPage() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!location.hash) return undefined;
    const id = location.hash.replace('#', '');
    const timer = window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'instant' }), 0);
    return () => window.clearTimeout(timer);
  }, [location]);

  const handleSelectDestination = (destination) => {
    navigate(
      `/trips/new?destination=${encodeURIComponent(`${destination.name}, ${destination.country}`)}`
    );
  };

  return (
    <PublicLayout overlayNav>
      <SectionRail />
      <div id="top"><HeroScene /></div>
      <StatementScene />
      <DayScene />
      <TripStack />

      <div id="explore" className="scroll-mt-[-1rem]">
        <PlaceGallery destinations={FEATURED} onSelect={handleSelectDestination} />
      </div>

      <DuskScene />
    </PublicLayout>
  );
}
