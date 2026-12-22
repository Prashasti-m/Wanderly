import React, { useEffect, useState } from 'react';
import { Check, Plus, Sliders, X } from 'lucide-react';
import Button from '../../components/Button';
import BudgetSelector, { MAX_BUDGET } from '../../components/BudgetSelector';
import {
  ACCOMMODATION_PREFERENCES,
  ACTIVITY_PREFERENCES,
  FOOD_PREFERENCES,
  TRAVEL_INTERESTS,
  TRAVEL_VIBES,
} from '../../data/mockData';

function TagGroupSelector({
  label,
  presets,
  selected,
  onChange,
  placeholder,
  maxItems = 15,
}) {
  const [customValue, setCustomValue] = useState('');
  const allOptions = [...presets];
  for (const item of selected) {
    if (!allOptions.some((preset) => preset.toLowerCase() === item.toLowerCase())) {
      allOptions.push(item);
    }
  }

  const toggleItem = (item) => {
    const exists = selected.some((entry) => entry.toLowerCase() === item.toLowerCase());
    if (exists) {
      onChange(selected.filter((entry) => entry.toLowerCase() !== item.toLowerCase()));
    } else if (selected.length < maxItems) {
      onChange([...selected, item]);
    }
  };

  const addCustom = () => {
    const clean = customValue.replace(/\s+/g, ' ').trim();
    if (clean.length < 2 || clean.length > 40) return;
    if (!selected.some((entry) => entry.toLowerCase() === clean.toLowerCase()) && selected.length < maxItems) {
      onChange([...selected, clean]);
    }
    setCustomValue('');
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-[#172B45]">{label}</label>
        <span className="text-[11px] text-slate-400">{selected.length} selected</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {allOptions.map((item) => {
          const isSelected = selected.some((entry) => entry.toLowerCase() === item.toLowerCase());
          const isCustom = !presets.some((preset) => preset.toLowerCase() === item.toLowerCase());
          return (
            <button
              key={item}
              type="button"
              onClick={() => toggleItem(item)}
              aria-pressed={isSelected}
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all ${
                isSelected
                  ? 'border-[#397FC5]/40 bg-[#78B8ED]/20 font-semibold text-[#397FC5]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {isSelected && <Check className="h-3 w-3" />}
              <span>{item}</span>
              {isCustom && isSelected && <X className="h-3 w-3 opacity-70" />}
            </button>
          );
        })}
      </div>
      <div className="mt-2.5 flex gap-2">
        <input
          type="text"
          maxLength={40}
          value={customValue}
          onChange={(e) => setCustomValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addCustom();
            }
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs focus:border-[#397FC5] focus:outline-none"
        />
        <Button type="button" variant="outline" size="sm" onClick={addCustom} iconLeft={<Plus className="h-3.5 w-3.5" />}>
          Add
        </Button>
      </div>
    </div>
  );
}

export default function MemberPreferencesForm({
  initialPreferences,
  onSubmit,
  onCancel,
  isSaving = false,
  title = 'Update My Preferences',
  description = 'These preferences are yours and can be updated later.',
  submitLabel = 'Save My Preferences',
  budgetLabel = 'Your Individual Budget',
  budgetInputId = 'member-budget',
  showHeader = true,
  className = 'space-y-5 rounded-3xl border border-slate-100 bg-white p-5 shadow-soft sm:p-6',
}) {
  const [budget, setBudget] = useState('');
  const [vibes, setVibes] = useState([]);
  const [interests, setInterests] = useState([]);
  const [foodPreferences, setFoodPreferences] = useState([]);
  const [accommodationPreferences, setAccommodationPreferences] = useState([]);
  const [activityPreferences, setActivityPreferences] = useState([]);
  const [error, setError] = useState('');

  const serializedInitial = JSON.stringify({
    submitted: Boolean(initialPreferences?.submitted),
    budget: initialPreferences?.budget ?? null,
    travelVibe: initialPreferences?.travelVibe || '',
    interests: initialPreferences?.interests || [],
    foodPreferences: initialPreferences?.foodPreferences || [],
    accommodationPreferences: initialPreferences?.accommodationPreferences || [],
    activityPreferences: initialPreferences?.activityPreferences || [],
  });

  useEffect(() => {
    const parsed = JSON.parse(serializedInitial);
    const submitted = Boolean(parsed.submitted);
    setBudget(submitted && parsed.budget ? String(parsed.budget) : '');
    const parsedVibes = submitted
      ? String(parsed.travelVibe || '')
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      : [];
    setVibes(parsedVibes);
    setInterests(submitted ? parsed.interests : []);
    setFoodPreferences(submitted ? parsed.foodPreferences : []);
    setAccommodationPreferences(submitted ? parsed.accommodationPreferences : []);
    setActivityPreferences(submitted ? parsed.activityPreferences : []);
  }, [serializedInitial]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const numericBudget = Number(budget);
    if (!Number.isSafeInteger(numericBudget) || numericBudget <= 0 || numericBudget > MAX_BUDGET) {
      setError('Enter a whole-rupee budget from ₹1 to ₹10,00,000.');
      return;
    }
    if (!vibes.length) {
      setError('Choose or add at least one preferred travel vibe.');
      return;
    }
    if (!interests.length) {
      setError('Select or add at least one travel interest.');
      return;
    }
    setError('');
    try {
      await onSubmit({
        budget: numericBudget,
        vibe: vibes.join(', '),
        interests,
        foodPreferences,
        accommodationPreferences,
        activityPreferences,
      });
    } catch (submitError) {
      setError(submitError.message || 'Unable to save your preferences. Try again.');
    }
  };

  return (
    <form onSubmit={handleSubmit} className={className}>
      {showHeader && (
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#397FC5]/10 text-[#397FC5]">
            <Sliders className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-[#172B45]">{title}</h2>
            <p className="text-xs text-slate-500">{description}</p>
          </div>
        </div>
      )}

      <BudgetSelector
        id={budgetInputId}
        label={budgetLabel}
        value={budget}
        onChange={setBudget}
      />

      <TagGroupSelector
        label="Preferred Travel Vibe (at least 1)"
        presets={TRAVEL_VIBES}
        selected={vibes}
        onChange={setVibes}
        placeholder="Add custom travel style (e.g., Slow Backpacker)"
        maxItems={10}
      />

      <TagGroupSelector
        label="Travel Interests (at least 1)"
        presets={TRAVEL_INTERESTS}
        selected={interests}
        onChange={setInterests}
        placeholder="Add custom interest (e.g., Temple Architecture)"
        maxItems={20}
      />

      <TagGroupSelector
        label="Food Preferences"
        presets={FOOD_PREFERENCES}
        selected={foodPreferences}
        onChange={setFoodPreferences}
        placeholder="Add food preference (e.g., South Indian Filter Coffee)"
      />

      <TagGroupSelector
        label="Accommodation Preferences"
        presets={ACCOMMODATION_PREFERENCES}
        selected={accommodationPreferences}
        onChange={setAccommodationPreferences}
        placeholder="Add stay preference (e.g., Heritage Haveli)"
      />

      <TagGroupSelector
        label="Preferred Activities"
        presets={ACTIVITY_PREFERENCES}
        selected={activityPreferences}
        onChange={setActivityPreferences}
        placeholder="Add activity preference (e.g., Kayaking)"
      />

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
      <div className={onCancel ? 'flex flex-wrap justify-end gap-2 pt-1' : ''}>
        {onCancel && (
          <Button type="button" variant="ghost" disabled={isSaving} onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" className={onCancel ? '' : 'w-full'} disabled={isSaving}>
          {isSaving ? 'Saving...' : submitLabel}
        </Button>
      </div>
    </form>
  );
}
