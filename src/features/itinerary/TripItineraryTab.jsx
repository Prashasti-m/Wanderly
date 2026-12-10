import React, { useState } from 'react';
import {
  Sparkles,
  Sun,
  Sunset,
  Moon,
  MapPin,
  Clock,
  Plus,
  Loader2,
  Bot,
} from 'lucide-react';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import SmartImage from '../../components/SmartImage';
import EmptyState from '../../components/EmptyState';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency, formatDate } from '../../utils/formatters';

const SLOT_CONFIG = {
  Morning: { icon: Sun, badge: 'bg-[#FFAA5C]/20 text-[#C96B16]' },
  Afternoon: { icon: Sunset, badge: 'bg-[#65B9D2]/20 text-[#087E83]' },
  Evening: { icon: Moon, badge: 'bg-[#172B4D]/10 text-[#172B4D]' },
};

export default function TripItineraryTab({ trip }) {
  const { regenerateItinerary, addItineraryActivity } = useTrips();
  const { showToast } = useToast();
  const [selectedDay, setSelectedDay] = useState(trip.itinerary?.[0]?.day || 1);
  const [generating, setGenerating] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [form, setForm] = useState({
    day: 1,
    slot: 'Morning',
    title: '',
    location: '',
    cost: '25',
    duration: '2 hrs',
  });
  const [formError, setFormError] = useState('');

  const itinerary = trip.itinerary || [];
  const activeDay = itinerary.find((d) => d.day === selectedDay) || itinerary[0];

  const handleGenerateAI = () => {
    setGenerating(true);
    setTimeout(() => {
      regenerateItinerary(trip.id);
      setGenerating(false);
      setSelectedDay(1);
      showToast('AI Itinerary updated based on group budget and vibe!');
    }, 950);
  };

  const handleAddActivity = (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.location.trim()) {
      setFormError('Activity name and location are required.');
      return;
    }
    addItineraryActivity(trip.id, form.day, form);
    showToast('Added stop to your itinerary!');
    setSelectedDay(Number(form.day));
    setForm({ day: 1, slot: 'Morning', title: '', location: '', cost: '25', duration: '2 hrs' });
    setFormError('');
    setAddModalOpen(false);
  };

  const dayEstimatedTotal = (activeDay?.activities || []).reduce(
    (sum, a) => sum + (Number(a.cost) || 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col gap-4 rounded-3xl border border-slate-100 bg-white p-5 sm:flex-row sm:items-center sm:justify-between shadow-soft">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#087E83] to-[#65B9D2] text-white">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display text-lg font-bold text-[#172B4D]">
                AI-Powered Day-Wise Itinerary
              </h3>
              <span className="rounded-full bg-[#087E83]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#087E83]">
                CrewAI Preview
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Organized by Morning, Afternoon &amp; Evening around {trip.destination} within{' '}
              {formatCurrency(trip.budgetPerPerson)}/person.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            iconLeft={<Plus className="h-4 w-4" />}
            onClick={() => {
              setForm((prev) => ({ ...prev, day: activeDay?.day || 1 }));
              setAddModalOpen(true);
            }}
          >
            Add Activity
          </Button>
          <Button
            size="sm"
            disabled={generating}
            onClick={handleGenerateAI}
            iconLeft={
              generating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )
            }
          >
            {generating ? 'Researching Stops...' : 'Generate AI Itinerary'}
          </Button>
        </div>
      </div>

      {itinerary.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No itinerary days yet"
          description="Click Generate AI Itinerary to build a personalized day-by-day plan for your group."
          actionLabel="Generate AI Itinerary"
          onAction={handleGenerateAI}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Day Selector Sidebar */}
          <div className="lg:col-span-3 flex lg:flex-col gap-2 overflow-x-auto no-scrollbar pb-1">
            {itinerary.map((day) => {
              const isSelected = day.day === activeDay?.day;
              const dayCost = day.activities.reduce((s, a) => s + (Number(a.cost) || 0), 0);
              return (
                <button
                  key={day.day}
                  type="button"
                  onClick={() => setSelectedDay(day.day)}
                  className={`shrink-0 text-left rounded-2xl border p-4 transition-all min-w-[170px] lg:min-w-0 ${
                    isSelected
                      ? 'border-[#087E83] bg-[#087E83] text-white shadow-sm'
                      : 'border-slate-100 bg-white text-[#172B4D] hover:border-[#087E83]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-bold uppercase tracking-wider ${
                        isSelected ? 'text-[#FFAA5C]' : 'text-[#087E83]'
                      }`}
                    >
                      Day {day.day}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        isSelected ? 'text-white/80' : 'text-slate-400'
                      }`}
                    >
                      ~{formatCurrency(dayCost)}
                    </span>
                  </div>
                  <p className="mt-1 font-display text-sm font-bold line-clamp-1">
                    {day.title.replace(/^Day \d+:\s*/, '')}
                  </p>
                  <p
                    className={`mt-0.5 text-[11px] ${
                      isSelected ? 'text-white/75' : 'text-slate-500'
                    }`}
                  >
                    {formatDate(day.date)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Active Day Timeline */}
          <div className="lg:col-span-9 space-y-4">
            {activeDay && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#087E83]/10 via-[#65B9D2]/10 to-white border border-[#087E83]/15 px-5 py-4">
                  <div>
                    <h4 className="font-display text-base font-bold text-[#172B4D]">
                      Day {activeDay.day} — {activeDay.title}
                    </h4>
                    <p className="mt-0.5 text-xs text-slate-600 flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#087E83] shrink-0" />
                      {activeDay.aiNote}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white px-3.5 py-2 border border-slate-200/80 text-right">
                    <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                      Est. Day Cost
                    </span>
                    <span className="font-display text-sm font-bold text-[#087E83]">
                      {formatCurrency(dayEstimatedTotal)} / person
                    </span>
                  </div>
                </div>

                <div className="space-y-4">
                  {activeDay.activities.map((activity) => {
                    const slotCfg = SLOT_CONFIG[activity.slot] || SLOT_CONFIG.Morning;
                    const SlotIcon = slotCfg.icon;
                    return (
                      <div
                        key={activity.id}
                        className="group flex flex-col sm:flex-row overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-soft transition-all hover:shadow-card"
                      >
                        <div className="sm:w-52 h-44 sm:h-auto shrink-0 overflow-hidden">
                          <SmartImage
                            src={activity.image}
                            alt={activity.title}
                            fallbackLabel={activity.location}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        </div>
                        <div className="flex flex-1 flex-col justify-between p-5">
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${slotCfg.badge}`}
                              >
                                <SlotIcon className="h-3.5 w-3.5" />
                                {activity.slot}
                              </span>
                              {activity.aiRecommended && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#087E83]/10 px-2.5 py-1 text-[11px] font-semibold text-[#087E83]">
                                  <Sparkles className="h-3 w-3" />
                                  AI Recommended
                                </span>
                              )}
                            </div>

                            <h5 className="mt-3 font-display text-base font-bold text-[#172B4D]">
                              {activity.title}
                            </h5>
                            <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-500">
                              <MapPin className="h-3.5 w-3.5 text-[#087E83]" />
                              {activity.location}
                            </p>
                          </div>

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                            <span className="inline-flex items-center gap-1.5 text-slate-500">
                              <Clock className="h-3.5 w-3.5 text-[#65B9D2]" />
                              {activity.duration}
                            </span>
                            <span className="font-display text-sm font-bold text-[#172B4D]">
                              Est. {formatCurrency(activity.cost)}
                              <span className="font-sans text-xs font-normal text-slate-400">
                                {' '}
                                / person
                              </span>
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Add Activity Modal */}
      <Modal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add Itinerary Activity"
        subtitle="Add a custom stop to any day of your trip"
      >
        <form onSubmit={handleAddActivity} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">Day</label>
              <select
                value={form.day}
                onChange={(e) => setForm({ ...form, day: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
              >
                {itinerary.map((d) => (
                  <option key={d.day} value={d.day}>
                    Day {d.day}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">Time Slot</label>
              <select
                value={form.slot}
                onChange={(e) => setForm({ ...form, slot: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
              >
                <option value="Morning">Morning</option>
                <option value="Afternoon">Afternoon</option>
                <option value="Evening">Evening</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1">
              Activity Title
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => {
                setForm({ ...form, title: e.target.value });
                setFormError('');
              }}
              placeholder="e.g., Sunset Kayak Tour"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1">Location</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => {
                setForm({ ...form, location: e.target.value });
                setFormError('');
              }}
              placeholder="e.g., Harbor Pier 4"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                Est. Cost ($ / person)
              </label>
              <input
                type="number"
                min="0"
                value={form.cost}
                onChange={(e) => setForm({ ...form, cost: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">Duration</label>
              <input
                type="text"
                value={form.duration}
                onChange={(e) => setForm({ ...form, duration: e.target.value })}
                placeholder="2 hrs"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
              />
            </div>
          </div>

          {formError && <p className="text-xs text-rose-600">{formError}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setAddModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Add Stop</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
