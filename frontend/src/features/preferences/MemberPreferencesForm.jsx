import React, { useEffect, useState } from 'react';
import Button from '../../components/Button';
import PhotoChoice from '../../components/PhotoChoice';
import TagPicker from '../../components/TagPicker';
import BudgetSelector, { MAX_BUDGET } from '../../components/BudgetSelector';
import {
  ACCOMMODATION_PREFERENCES,
  ACTIVITY_PREFERENCES,
  FOOD_PREFERENCES,
  TRAVEL_INTERESTS,
  TRAVEL_VIBES,
} from '../../data/mockData';

export default function MemberPreferencesForm({
  initialPreferences,
  onSubmit,
  onCancel,
  isSaving = false,
  title = 'Update my preferences',
  description = 'These preferences are yours and can be updated later.',
  submitLabel = 'Save my preferences',
  budgetLabel = 'Your individual budget',
  budgetInputId = 'member-budget',
  showHeader = true,
  className = 'space-y-8 sm:space-y-12 panel p-4 sm:p-8',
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
        <div>
          <h2 className="text-[1.375rem] sm:text-[1.75rem] font-bold leading-tight tracking-[-0.03em] text-ink">{title}</h2>
          <p className="mt-1.5 text-base text-muted">{description}</p>
        </div>
      )}

      <BudgetSelector
        id={budgetInputId}
        label={budgetLabel}
        value={budget}
        onChange={setBudget}
      />

      <fieldset className="min-w-0">
        <legend className="text-xl font-bold tracking-[-0.025em]">How do you like to travel?</legend>
        <div className="mt-3.5">
          <PhotoChoice
            label="Travel style"
            options={TRAVEL_VIBES}
            selected={vibes}
            onToggle={(vibe) => setVibes(vibes.includes(vibe) ? vibes.filter((item) => item !== vibe) : [...vibes, vibe])}
          />
        </div>
      </fieldset>

      <TagPicker
        label="What do you want to do?"
        presets={TRAVEL_INTERESTS}
        selected={interests}
        onChange={setInterests}
        placeholder="Add custom interest (e.g., Temple Architecture)"
        maxItems={20}
      />

      <TagPicker
        label="What do you like to eat?"
        presets={FOOD_PREFERENCES}
        selected={foodPreferences}
        onChange={setFoodPreferences}
        placeholder="Add food preference (e.g., South Indian Filter Coffee)"
      />

      <TagPicker
        label="Where do you like to stay?"
        presets={ACCOMMODATION_PREFERENCES}
        selected={accommodationPreferences}
        onChange={setAccommodationPreferences}
        placeholder="Add stay preference (e.g., Heritage Haveli)"
      />

      <TagPicker
        label="How do you like to spend a day?"
        presets={ACTIVITY_PREFERENCES}
        selected={activityPreferences}
        onChange={setActivityPreferences}
        placeholder="Add activity preference (e.g., Kayaking)"
      />

      {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-base text-rose-800">{error}</p>}
      <div className={onCancel ? 'flex flex-wrap justify-end gap-2 pt-1' : ''}>
        {onCancel && (
          <Button type="button" variant="ghost" disabled={isSaving} onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="lg" className={onCancel ? '' : 'w-full'} disabled={isSaving}>
          {isSaving ? 'Saving...' : submitLabel}
        </Button>
      </div>
    </form>
  );
}
