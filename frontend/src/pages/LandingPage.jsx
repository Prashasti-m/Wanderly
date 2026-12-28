import React, { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  MapPin,
  Receipt,
  ShieldCheck,
  Sliders,
  Sparkles,
  ThumbsUp,
  Users,
  Wallet,
} from 'lucide-react';
import PublicLayout from '../layouts/PublicLayout';
import Button from '../components/Button';
import FeatureCard from '../components/FeatureCard';
import DestinationCarousel from '../components/DestinationCarousel';
import { POPULAR_DESTINATIONS } from '../data/mockData';
import { useAuth } from '../context/AuthContext';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Create Your Group',
    description:
      "Pick a destination, set target dates, invite friends by email, and collect everyone's individual budget and travel vibe.",
    icon: Users,
  },
  {
    step: '02',
    title: 'Plan Together',
    description:
      'Vote on places, preview them on an interactive OpenStreetMap, and organize morning-to-evening plans with AI assistance.',
    icon: Sliders,
  },
  {
    step: '03',
    title: 'Travel Without Worry',
    description:
      'Log expenses on the go, see who owes whom instantly, and follow weather-tailored packing checklists together.',
    icon: Compass,
  },
];

const FEATURES = [
  {
    icon: Sparkles,
    title: 'AI-Powered Itinerary',
    badge: 'CrewAI Ready',
    accent: 'teal',
    description:
      "Generate balanced morning, afternoon, and evening schedules matched to your crew's travel pace, vibe, and daily budget.",
  },
  {
    icon: Wallet,
    title: 'Group Budget Planning',
    badge: 'Transparent',
    accent: 'sky',
    description:
      "Collect each traveler's comfortable spending range up front so accommodations and activities fit everyone's wallet.",
  },
  {
    icon: ThumbsUp,
    title: 'Collaborative Voting',
    badge: 'Democratic',
    accent: 'amber',
    description:
      'Suggest restaurants, tours, and neighborhoods—then upvote or pass together with instant group approval rankings.',
  },
  {
    icon: Receipt,
    title: 'Smart Expense Splitting',
    badge: 'Zero Math',
    accent: 'teal',
    description:
      'Track shared stays, trains, and dinners while Wanderly calculates the exact minimum transfers for who owes whom.',
  },
  {
    icon: MapPin,
    title: 'Interactive Maps',
    badge: 'OpenStreetMap',
    accent: 'sky',
    description:
      'Visualize every itinerary stop and voted attraction on an interactive map so you never zigzag across town.',
  },
  {
    icon: ShieldCheck,
    title: 'Packing & Readiness',
    badge: 'Weather-Aware',
    accent: 'amber',
    description:
      'Stay organized with categorized group packing checklists and trip readiness insights before departure day.',
  },
];

export default function LandingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace('#', '');
      window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  }, [location]);

  const handleSelectDestination = (destination) => {
    navigate(
      `/trips/new?destination=${encodeURIComponent(`${destination.name}, ${destination.country}`)}`
    );
  };

  return (
    <PublicLayout>
      <section className="overflow-hidden bg-[#F3F7FD]">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 pt-4 pb-14 sm:px-6 sm:pt-5 sm:pb-16 lg:grid-cols-2 lg:px-8 lg:pt-4 lg:pb-4">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#78B8ED]/35 bg-white px-4 py-2 text-xs font-semibold text-[#163B5C] shadow-sm">
              <Sparkles className="h-3.5 w-3.5 text-[#397FC5]" />
              <span>Your group. Your budget. One unforgettable journey.</span>
            </div>

            <h1 className="mt-7 font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-[#172B45] sm:text-5xl lg:text-6xl">
              The best trips are planned{' '}
              <span className="text-[#397FC5]">together.</span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-[#64748B] sm:text-lg">
              Bring your whole travel crew into one calm workspace—align budgets, vote on places,
              map your route, and share expenses without the spreadsheet chaos.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/trips/new">
                <Button size="lg" iconRight={<ArrowRight className="h-4 w-4" />}>
                  Plan Your Trip
                </Button>
              </Link>
              <a href="#explore">
                <Button size="lg" variant="outline">
                  Explore Destinations
                </Button>
              </a>
            </div>

            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-xs font-medium text-[#64748B]">
              {[
                'No messy group spreadsheets',
                'Fair automatic cost splitting',
                'AI-assisted itinerary planning',
              ].map((benefit) => (
                <span key={benefit} className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#087E8B]" />
                  {benefit}
                </span>
              ))}
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-xl lg:ml-auto">
            <div className="absolute -right-6 -top-6 h-36 w-36 rounded-full bg-[#78B8ED]/25 blur-3xl" />
            <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#397FC5] via-[#163B5C] to-[#102F4D] p-7 text-white shadow-[0_32px_80px_-28px_rgba(16,47,77,0.35)] sm:p-9">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-[#E1F0FC]">
                <Compass className="h-3.5 w-3.5" />
                Made for the whole crew
              </span>
              <h2 className="mt-5 max-w-md text-2xl font-bold leading-tight sm:text-3xl">
                One thoughtful space for your whole trip.
              </h2>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-white/75">
                Bring the details together, make decisions as a group, and spend less time
                coordinating.
              </p>
              <div className="mt-7 space-y-3">
                {[
                  [Wallet, 'Budgets that work for everyone', 'Keep group spending clear and fair.'],
                  [MapPin, 'Plans made together', 'Vote on places and shape your itinerary.'],
                  [Receipt, 'Shared costs, sorted', 'Track expenses without awkward math.'],
                ].map(([Icon, title, detail]) => (
                  <div
                    key={title}
                    className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-white/10 p-3.5"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#78B8ED] text-[#102F4D]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold">{title}</span>
                      <span className="mt-0.5 block text-xs text-white/70">{detail}</span>
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-6 inline-flex items-center gap-2 text-xs font-medium text-white/75">
                <CheckCircle2 className="h-4 w-4 text-[#78B8ED]" />
                Every voice has a place in the plan
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="bg-[#E1F0FC]/55 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="rounded-full bg-[#FFFFFF] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#397FC5]">
              How It Works
            </span>
            <h2 className="mt-3 text-3xl font-extrabold text-[#172B45] sm:text-4xl">
              From group chat chaos to confirmed itinerary in 3 steps
            </h2>
            <p className="mt-3 text-sm text-[#64748B] sm:text-base">
              Designed so every friend feels heard on budget, pace, and activities.
            </p>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {HOW_IT_WORKS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="relative min-h-[230px] rounded-2xl border border-[#DFE8F1] bg-white p-7 shadow-soft transition-all hover:-translate-y-1 hover:shadow-card"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#397FC5] text-white">
                      <Icon className="h-6 w-6" />
                    </div>
                    <span className="text-3xl font-extrabold text-[#DFE8F1]">{item.step}</span>
                  </div>
                  <h3 className="mt-6 text-xl font-bold text-[#172B45]">{item.title}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#64748B]">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <div id="explore">
        <DestinationCarousel
          destinations={POPULAR_DESTINATIONS}
          onSelect={handleSelectDestination}
        />
      </div>

      <section className="bg-white py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <span className="rounded-full bg-[#E1F0FC] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#397FC5]">
                Built for Real Friend Groups
              </span>
              <h2 className="mt-3 text-3xl font-extrabold text-[#172B45] sm:text-4xl">
                Everything your trip needs in one unified hub
              </h2>
            </div>
            <Link to="/dashboard">
              <Button variant="secondary" iconRight={<ArrowRight className="h-4 w-4" />}>
                Explore Live Workspace
              </Button>
            </Link>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <FeatureCard key={feature.title} {...feature} />
            ))}
          </div>
        </div>
      </section>

      <section id="about" className="bg-gradient-to-br from-[#397FC5] via-[#163B5C] to-[#102F4D] py-20 text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-6">
            <span className="rounded-full bg-white/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#E1F0FC]">
              Why Choose Wanderly
            </span>
            <h2 className="mt-4 text-3xl font-extrabold leading-tight sm:text-4xl">
              Half the planning time. Zero budget awkwardness.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-white/75">
              Most trips stall in group chats because budgets stay unspoken and one person ends up
              doing all the research. Wanderly turns trip planning into a shared, transparent
              experience from day one.
            </p>
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {[
                ['100%', 'Budget Clarity', 'Everyone sees per-person targets and recorded spend.'],
                ['Faster', 'Group Consensus', 'Visual voting replaces endless chat threads.'],
                ['One View', 'Who Owes Whom', 'Minimal settlement transfers after every receipt.'],
                ['AI-Assisted', 'Itinerary Research', 'Itinerary generation is backed by live destination research.'],
              ].map(([stat, label, description]) => (
                <div
                  key={label}
                  className="rounded-2xl border border-white/10 bg-white/10 p-4"
                >
                  <p className="text-2xl font-extrabold">{stat}</p>
                  <p className="mt-1 text-sm font-bold">{label}</p>
                  <p className="mt-0.5 text-xs text-white/70">{description}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="lg:col-span-6">
            <div className="rounded-3xl bg-white p-8 text-[#172B45] shadow-2xl">
              <h3 className="text-2xl font-extrabold">
                Ready to launch your next group adventure?
              </h3>
              <p className="mt-2 text-sm text-[#64748B]">
                Start a trip in under two minutes, invite your friends, and explore your
                interactive workspace right away.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/trips/new">
                  <Button size="lg" iconRight={<ArrowRight className="h-4 w-4" />}>
                    Create Your Trip Now
                  </Button>
                </Link>
                {!isLoading && (
                  isAuthenticated ? (
                    <Link to="/dashboard">
                      <Button size="lg" variant="outline">
                        Go to Dashboard
                      </Button>
                    </Link>
                  ) : (
                    <Link to="/signup">
                      <Button size="lg" variant="outline">
                        Sign Up Free
                      </Button>
                    </Link>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
