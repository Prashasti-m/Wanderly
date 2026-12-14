import React, { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Wallet,
  ThumbsUp,
  Receipt,
  MapPin,
  Users,
  Compass,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  Sliders,
} from 'lucide-react';
import PublicLayout from '../layouts/PublicLayout';
import Button from '../components/Button';
import FeatureCard from '../components/FeatureCard';
import DestinationCard from '../components/DestinationCard';
import SmartImage from '../components/SmartImage';
import { HERO_IMAGE, POPULAR_DESTINATIONS } from '../data/mockData';

export default function LandingPage() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace('#', '');
      const el = document.getElementById(id);
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 60);
      }
    }
  }, [location]);

  const handleSelectDestination = (dest) => {
    navigate(`/trips/new?destination=${encodeURIComponent(`${dest.name}, ${dest.country}`)}`);
  };

  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          <SmartImage
            src={HERO_IMAGE}
            alt="Group of friends exploring a scenic destination together"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#172B4D]/92 via-[#172B4D]/75 to-[#087E83]/55" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8 lg:py-32">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7 text-white">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-semibold text-[#FFAA5C] backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Your group. Your budget. One unforgettable journey.</span>
              </div>

              <h1 className="mt-6 font-display text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl leading-[1.1]">
                Travel Together.{' '}
                <span className="text-[#65B9D2]">Plan Smarter.</span>
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-200 sm:text-lg">
                Wanderly brings your whole travel crew into one calm workspace—align individual
                budgets, vote on must-visit places, map your route, and split every expense without
                awkward spreadsheet math.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link to="/trips/new">
                  <Button
                    size="lg"
                    variant="accent"
                    className="font-bold"
                    iconRight={<ArrowRight className="h-4.5 w-4.5" />}
                  >
                    Plan Your Trip
                  </Button>
                </Link>
                <a href="#explore">
                  <Button
                    size="lg"
                    variant="outline"
                    className="border-white/30 bg-white/10 text-white backdrop-blur-md hover:bg-white hover:text-[#172B4D]"
                  >
                    Explore Destinations
                  </Button>
                </a>
              </div>

              <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-3 text-xs font-medium text-white/80">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#FFAA5C]" />
                  No messy group spreadsheets
                </span>
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#FFAA5C]" />
                  Fair automatic cost splitting
                </span>
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#FFAA5C]" />
                  AI itinerary assistant ready
                </span>
              </div>
            </div>

            {/* Interactive UI Preview Card */}
            <div className="hidden lg:block lg:col-span-5">
              <div className="rounded-3xl border border-white/20 bg-white/95 p-6 shadow-2xl backdrop-blur-md text-[#172B4D]">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#087E83]">
                      Live Trip Snapshot
                    </span>
                    <h3 className="font-display text-lg font-bold">Kyoto &amp; Osaka Crew</h3>
                  </div>
                  <span className="rounded-full bg-[#ECF8F8] px-3 py-1 text-xs font-bold text-[#087E83]">
                    4 Travelers
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-[#F8FAFC] p-3.5">
                    <p className="text-[11px] text-slate-500">Group Budget</p>
                    <p className="mt-0.5 font-display text-xl font-extrabold text-[#172B4D]">
                      ₹32,000
                    </p>
                    <p className="text-[11px] text-[#087E83] font-semibold">₹8,000 / person</p>
                  </div>
                  <div className="rounded-2xl bg-[#FFF6ED] p-3.5">
                    <p className="text-[11px] text-slate-500">Top Voted Spot</p>
                    <p className="mt-0.5 font-display text-sm font-bold text-[#172B4D] line-clamp-1">
                      Fushimi Inari Sunrise
                    </p>
                    <p className="mt-1 text-[11px] font-semibold text-[#C96B16]">
                      100% Group Approval
                    </p>
                  </div>
                </div>

                <div className="mt-4 rounded-2xl border border-slate-100 bg-white p-3.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-500">Auto Cost Split Preview</span>
                    <span className="text-[#087E83]">3 transfers settled</span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-xs text-[#172B4D]">
                    <span>Liam → Jordan (Machiya Stay)</span>
                    <span className="font-bold text-[#087E83]">₹1,850</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-xs text-[#172B4D]">
                    <span>Maya → Chloe (Tea Ceremony)</span>
                    <span className="font-bold text-[#087E83]">₹420</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="rounded-full bg-[#087E83]/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#087E83]">
            How It Works
          </span>
          <h2 className="mt-3 font-display text-3xl font-extrabold text-[#172B4D] sm:text-4xl">
            From group chat chaos to confirmed itinerary in 3 steps
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-600">
            Designed so every friend feels heard on budget, pace, and activities.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            {
              step: '01',
              title: 'Create Your Group',
              desc: 'Pick a destination, set target dates, invite friends by email, and collect everyone’s individual budget and travel vibe.',
              icon: Users,
              color: 'bg-[#087E83] text-white',
            },
            {
              step: '02',
              title: 'Plan Together',
              desc: 'Vote on places, preview them on an interactive OpenStreetMap, and organize morning-to-evening plans with AI assistance.',
              icon: Sliders,
              color: 'bg-[#65B9D2] text-white',
            },
            {
              step: '03',
              title: 'Travel Without Worry',
              desc: 'Log expenses on the go, see who owes whom instantly, and follow weather-tailored packing checklists together.',
              icon: Compass,
              color: 'bg-[#FFAA5C] text-[#172B4D]',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="relative rounded-3xl border border-slate-100 bg-white p-7 shadow-soft transition-all hover:-translate-y-1 hover:shadow-card"
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm ${item.color}`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <span className="font-display text-3xl font-extrabold text-slate-200">
                    {item.step}
                  </span>
                </div>
                <h3 className="mt-6 font-display text-xl font-bold text-[#172B4D]">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Feature Showcase */}
      <section className="bg-white border-y border-slate-100 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <span className="rounded-full bg-[#65B9D2]/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#087E83]">
                Built for Real Friend Groups
              </span>
              <h2 className="mt-3 font-display text-3xl font-extrabold text-[#172B4D] sm:text-4xl">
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
            <FeatureCard
              icon={Sparkles}
              title="AI-Powered Itinerary"
              badge="CrewAI Ready"
              accent="teal"
              description="Generate balanced morning, afternoon, and evening schedules matched to your crew’s travel pace, vibe, and daily budget."
            />
            <FeatureCard
              icon={Wallet}
              title="Group Budget Planning"
              badge="Transparent"
              accent="sky"
              description="Collect each traveler’s comfortable spending range up front so accommodations and activities fit everyone’s wallet."
            />
            <FeatureCard
              icon={ThumbsUp}
              title="Collaborative Voting"
              badge="Democratic"
              accent="amber"
              description="Suggest restaurants, tours, and neighborhoods—then upvote or pass together with instant group approval rankings."
            />
            <FeatureCard
              icon={Receipt}
              title="Smart Expense Splitting"
              badge="Zero Math"
              accent="teal"
              description="Track shared stays, trains, and dinners while Wanderly calculates the exact minimum transfers for who owes whom."
            />
            <FeatureCard
              icon={MapPin}
              title="Interactive Maps"
              badge="OpenStreetMap"
              accent="sky"
              description="Visualize every itinerary stop and voted attraction on an interactive Leaflet map so you never zigzag across town."
            />
            <FeatureCard
              icon={ShieldCheck}
              title="Packing & Readiness"
              badge="Weather-Aware"
              accent="amber"
              description="Stay organized with categorized group packing checklists and trip readiness insights before departure day."
            />
          </div>
        </div>
      </section>

      {/* Popular Destinations */}
      <section id="explore" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="rounded-full bg-[#FFAA5C]/20 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#C96B16]">
              Popular Destinations
            </span>
            <h2 className="mt-3 font-display text-3xl font-extrabold text-[#172B4D] sm:text-4xl">
              Where will your crew head next?
            </h2>
          </div>
          <Link
            to="/explore"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#087E83] hover:text-[#066367]"
          >
            View all destinations
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {POPULAR_DESTINATIONS.map((dest) => (
            <DestinationCard
              key={dest.id}
              destination={dest}
              onSelect={handleSelectDestination}
            />
          ))}
        </div>
      </section>

      {/* Why Choose Wanderly */}
      <section id="about" className="bg-gradient-to-br from-[#172B4D] via-[#1B355C] to-[#087E83] py-20 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <span className="rounded-full bg-white/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#FFAA5C]">
                Why Choose Wanderly
              </span>
              <h2 className="mt-4 font-display text-3xl font-extrabold sm:text-4xl leading-tight">
                Half the planning time. Zero budget awkwardness.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-200">
                Most trips stall in group chats because budgets stay unspoken and one person ends
                up doing all the research. Wanderly turns trip planning into a shared, transparent
                experience from day one.
              </p>

              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                {[
                  {
                    stat: '100%',
                    label: 'Budget Clarity',
                    desc: 'Everyone sees per-person targets & real-time spend.',
                  },
                  {
                    stat: '3x',
                    label: 'Faster Consensus',
                    desc: 'Visual voting replaces endless chat threads.',
                  },
                  {
                    stat: '1 Click',
                    label: 'Who Owes Whom',
                    desc: 'Instant settlement summary after every receipt.',
                  },
                  {
                    stat: 'AI-Ready',
                    label: 'CrewAI Architecture',
                    desc: 'Modular design built for intelligent agent research.',
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm"
                  >
                    <p className="font-display text-2xl font-extrabold text-[#FFAA5C]">
                      {item.stat}
                    </p>
                    <p className="mt-1 font-display text-sm font-bold text-white">{item.label}</p>
                    <p className="mt-0.5 text-xs text-slate-200">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-3xl bg-white p-8 text-[#172B4D] shadow-2xl">
                <h3 className="font-display text-2xl font-extrabold">
                  Ready to launch your next group adventure?
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  Start a trip in under two minutes, invite your friends, and explore your
                  interactive workspace right away.
                </p>

                <div className="mt-6 flex flex-wrap gap-3">
                  <Link to="/trips/new">
                    <Button size="lg" iconRight={<ArrowRight className="h-4.5 w-4.5" />}>
                      Create Your Trip Now
                    </Button>
                  </Link>
                  <Link to="/signup">
                    <Button size="lg" variant="outline">
                      Sign Up Free
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
