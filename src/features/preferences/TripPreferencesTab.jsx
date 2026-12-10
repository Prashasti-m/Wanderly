import React, { useState } from 'react';
import { Sliders, Check, Sparkles } from 'lucide-react';
import MemberAvatar from '../../components/MemberAvatar';
import Button from '../../components/Button';
import { TRAVEL_INTERESTS, TRAVEL_VIBES } from '../../data/mockData';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency } from '../../utils/formatters';

export default function TripPreferencesTab({ trip }) {
  const { updateMemberPreferences } = useTrips();
  const { showToast } = useToast();

  const currentMember = trip.members[0];
  const [budget, setBudget] = useState(currentMember?.budget || trip.budgetPerPerson || 1500);
  const [vibe, setVibe] = useState(currentMember?.vibe || trip.vibe || 'Adventure');
  const [interests, setInterests] = useState(currentMember?.interests || trip.interests || []);

  const toggleInterest = (item) => {
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]
    );
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!currentMember) return;
    updateMemberPreferences(trip.id, currentMember.id, {
      budget: Number(budget),
      vibe,
      interests,
    });
    showToast('Your trip preferences were updated!');
  };

  const avgBudget =
    trip.members.reduce((sum, m) => sum + (Number(m.budget) || trip.budgetPerPerson), 0) /
    Math.max(1, trip.members.length);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Group Alignment Matrix */}
      <div className="lg:col-span-7 space-y-5">
        <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-[#172B4D]">
                Group Budget &amp; Vibe Alignment
              </h3>
              <p className="text-xs text-slate-500">
                Average group target:{' '}
                <strong className="text-[#087E83]">{formatCurrency(avgBudget)}</strong> / person
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#087E83]/10 px-3 py-1 text-xs font-semibold text-[#087E83]">
              <Sparkles className="h-3.5 w-3.5" />
              Used by AI Planner
            </span>
          </div>

          <div className="mt-5 space-y-3.5">
            {trip.members.map((member) => (
              <div
                key={member.id}
                className="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <MemberAvatar name={member.name} color={member.avatarColor} size="md" />
                    <div>
                      <p className="text-sm font-bold text-[#172B4D]">{member.name}</p>
                      <p className="text-xs text-slate-500">
                        Preferred Vibe:{' '}
                        <span className="font-semibold text-[#087E83]">
                          {member.vibe || trip.vibe}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="rounded-xl bg-white px-3.5 py-1.5 border border-slate-200/80 text-right">
                    <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                      Max Budget
                    </span>
                    <span className="font-display text-sm font-bold text-[#172B4D]">
                      {formatCurrency(member.budget || trip.budgetPerPerson)}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(member.interests || []).map((tag) => (
                    <span
                      key={tag}
                      className="rounded-lg bg-white border border-slate-200/70 px-2.5 py-1 text-[11px] font-medium text-[#42526E]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive My Preferences Editor */}
      <div className="lg:col-span-5">
        <form
          onSubmit={handleSave}
          className="rounded-3xl border border-slate-100 bg-white p-6 shadow-soft space-y-5"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#087E83]/10 text-[#087E83]">
              <Sliders className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-[#172B4D]">
                Update My Preferences
              </h3>
              <p className="text-xs text-slate-500">Adjust your budget &amp; travel style</p>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-[#172B4D] mb-2">
              <span>My Budget Target</span>
              <span className="text-[#087E83] font-display text-base">
                {formatCurrency(budget)}
              </span>
            </div>
            <input
              type="range"
              min={300}
              max={5000}
              step={50}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="w-full accent-[#087E83]"
            />
            <div className="flex justify-between text-[11px] text-slate-400 mt-1">
              <span>$300</span>
              <span>$2,500</span>
              <span>$5,000</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-2">
              Preferred Travel Vibe
            </label>
            <div className="flex flex-wrap gap-2">
              {TRAVEL_VIBES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setVibe(item)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
                    vibe === item
                      ? 'bg-[#087E83] text-white shadow-sm'
                      : 'bg-[#F8FAFC] text-[#42526E] border border-slate-200 hover:border-[#087E83]/40'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-2">
              Travel Interests
            </label>
            <div className="flex flex-wrap gap-2">
              {TRAVEL_INTERESTS.map((item) => {
                const active = interests.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleInterest(item)}
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium transition-all ${
                      active
                        ? 'bg-[#65B9D2]/20 text-[#087E83] border border-[#087E83]/40 font-semibold'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {active && <Check className="h-3 w-3" />}
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <Button type="submit" className="w-full">
            Save My Preferences
          </Button>
        </form>
      </div>
    </div>
  );
}
