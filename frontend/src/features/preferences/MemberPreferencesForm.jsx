import React, { useEffect, useState } from 'react';
import { Check, Sliders } from 'lucide-react';
import Button from '../../components/Button';
import BudgetSelector, { MAX_BUDGET } from '../../components/BudgetSelector';
import { TRAVEL_INTERESTS, TRAVEL_VIBES } from '../../data/mockData';

export default function MemberPreferencesForm({
  initialPreferences,
  onSubmit,
  isSaving = false,
  title = 'Update My Preferences',
  description = 'These preferences are yours and can be updated later.',
  submitLabel = 'Save My Preferences',
  budgetLabel = 'Your Individual Budget',
}) {
  const [budget, setBudget] = useState('');
  const [vibe, setVibe] = useState('');
  const [interests, setInterests] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    setBudget(initialPreferences?.submitted ? String(initialPreferences.budget) : '');
    setVibe(initialPreferences?.submitted ? initialPreferences.travelVibe || '' : '');
    setInterests(initialPreferences?.submitted ? initialPreferences.interests || [] : []);
  }, [initialPreferences?.submitted, initialPreferences?.budget, initialPreferences?.travelVibe, initialPreferences?.interests]);

  const toggleInterest = (item) => {
    setInterests((previous) => previous.includes(item)
      ? previous.filter((interest) => interest !== item)
      : [...previous, item]);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const numericBudget = Number(budget);
    if (!Number.isSafeInteger(numericBudget) || numericBudget <= 0 || numericBudget > MAX_BUDGET) {
      setError('Enter a whole-rupee budget from ₹1 to ₹10,00,000.');
      return;
    }
    if (!TRAVEL_VIBES.includes(vibe)) {
      setError('Choose your preferred travel vibe.');
      return;
    }
    if (!interests.length) {
      setError('Select at least one travel interest.');
      return;
    }
    setError('');
    try {
      await onSubmit({ budget: numericBudget, vibe, interests });
    } catch (submitError) {
      setError(submitError.message || 'Unable to save your preferences. Try again.');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-3xl border border-slate-100 bg-white p-5 shadow-soft sm:p-6">
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#087E83]/10 text-[#087E83]">
          <Sliders className="h-4.5 w-4.5" />
        </div>
        <div>
          <h2 className="font-display text-base font-bold text-[#172B4D]">{title}</h2>
          <p className="text-xs text-slate-500">{description}</p>
        </div>
      </div>

      <BudgetSelector
        id="member-budget"
        label={budgetLabel}
        value={budget}
        onChange={setBudget}
      />

      <div>
        <label className="mb-2 block text-xs font-semibold text-[#172B4D]">Preferred Travel Vibe</label>
        <div className="flex flex-wrap gap-2">
          {TRAVEL_VIBES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setVibe(item)}
              aria-pressed={vibe === item}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                vibe === item
                  ? 'border-[#087E83] bg-[#087E83] text-white shadow-sm'
                  : 'border-slate-200 bg-[#F8FAFC] text-[#42526E] hover:border-[#087E83]/40'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="mb-2 block text-xs font-semibold text-[#172B4D]">Travel Interests</label>
        <div className="flex flex-wrap gap-2">
          {TRAVEL_INTERESTS.map((item) => {
            const selected = interests.includes(item);
            return (
              <button
                key={item}
                type="button"
                onClick={() => toggleInterest(item)}
                aria-pressed={selected}
                className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all ${
                  selected
                    ? 'border-[#087E83]/40 bg-[#65B9D2]/20 font-semibold text-[#087E83]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {selected && <Check className="h-3 w-3" />}
                {item}
              </button>
            );
          })}
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
      <Button type="submit" className="w-full" disabled={isSaving}>
        {isSaving ? 'Saving...' : submitLabel}
      </Button>
    </form>
  );
}
