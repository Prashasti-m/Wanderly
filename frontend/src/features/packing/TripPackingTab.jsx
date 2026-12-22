import React, { useState } from 'react';
import {
  CloudSun,
  Plus,
  Check,
  Trash2,
  Shirt,
  Briefcase,
  Smartphone,
  Sparkles,
  FileText,
  RefreshCw,
  Droplets,
  Thermometer,
  Sun,
  Wind,
} from 'lucide-react';
import Button from '../../components/Button';
import { PACKING_CATEGORIES } from '../../data/mockData';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';

const WEATHER_BADGE_MAP = {
  live_forecast: {
    text: 'Live Forecast',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  mixed_forecast_and_seasonal: {
    text: 'Forecast + Multi-Year Climate',
    classes: 'bg-[#65B9D2]/15 text-[#087E83] border-[#65B9D2]/30',
  },
  historical_seasonal_average: {
    text: 'Historical Seasonal Average',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  unavailable: {
    text: 'Weather Unavailable · General Guide',
    classes: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

const SOURCE_TAG_MAP = {
  weather: { label: 'Weather', classes: 'bg-emerald-50 text-emerald-700' },
  climate: { label: 'Climate', classes: 'bg-amber-50 text-amber-700' },
  activity: { label: 'Activity', classes: 'bg-sky-50 text-sky-700' },
  ai: { label: 'AI Tip', classes: 'bg-violet-50 text-violet-700' },
  user: { label: 'Custom', classes: 'bg-slate-100 text-slate-700' },
  default: { label: 'Essential', classes: 'bg-[#087E83]/10 text-[#087E83]' },
};

const CATEGORY_ICONS = {
  Clothing: Shirt,
  'Travel Essentials': Briefcase,
  Electronics: Smartphone,
  'Personal Care': Sparkles,
  Documents: FileText,
};

export default function TripPackingTab({ trip, readOnly = false }) {
  const { togglePackingItem, addPackingItem, removePackingItem, refreshPackingList } = useTrips();
  const { showToast } = useToast();
  const isReadOnly = readOnly || trip.status === 'Completed';
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState(PACKING_CATEGORIES[0]);
  const [onlyUnpacked, setOnlyUnpacked] = useState(false);
  const [adding, setAdding] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyItemId, setBusyItemId] = useState(null);

  const items = trip.packingList || [];
  const packedCount = items.filter((i) => i.packed).length;
  const progress = items.length > 0 ? Math.round((packedCount / items.length) * 100) : 0;
  const weatherMeta = trip.weatherMeta || {};
  const weatherBadge = WEATHER_BADGE_MAP[weatherMeta.source] || WEATHER_BADGE_MAP.unavailable;
  const hasTemps =
    Number.isFinite(weatherMeta.tempMinC) && Number.isFinite(weatherMeta.tempMaxC);

  const handleAdd = async (e) => {
    e.preventDefault();
    const trimmed = itemName.trim();
    if (trimmed.length < 2) {
      showToast('Enter at least 2 characters for the packing item.', 'error');
      return;
    }
    setAdding(true);
    try {
      await addPackingItem(trip.id, { name: trimmed, category });
      showToast(`Added "${trimmed}" to ${category}`);
      setItemName('');
    } catch (error) {
      showToast(error.message || 'Could not add packing item.', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleToggle = async (item) => {
    setBusyItemId(item.id);
    try {
      await togglePackingItem(trip.id, item.id, !item.packed);
    } catch (error) {
      showToast(error.message || 'Could not update packing item.', 'error');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleRemove = async (item) => {
    setBusyItemId(item.id);
    try {
      await removePackingItem(trip.id, item.id);
      showToast(`Removed "${item.name}"`);
    } catch (error) {
      showToast(error.message || 'Could not remove packing item.', 'error');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const updated = await refreshPackingList(trip.id, { enrich: true });
      const label = updated?.weatherMeta?.label || 'weather estimate';
      showToast(`Packing list updated using ${label}. Packed & custom items kept.`);
    } catch (error) {
      showToast(error.message || 'Could not refresh weather & packing list.', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Weather + Progress Header */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7 rounded-3xl border border-slate-100 bg-white p-5 sm:p-6 shadow-soft flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#65B9D2]/15 px-3 py-1 text-xs font-semibold text-[#087E83]">
                  <CloudSun className="h-3.5 w-3.5" />
                  Weather-Aware Checklist
                </span>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${weatherBadge.classes}`}
                >
                  {weatherBadge.text}
                </span>
              </div>
              <h3 className="mt-3 font-display text-lg font-bold text-[#172B4D]">
                Smart Packing List
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {trip.weatherSummary || 'Tailored to destination climate and planned activities.'}
              </p>

              {hasTemps && (
                <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-medium text-[#172B4D]">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#F8FAFC] border border-slate-100 px-2.5 py-1">
                    <Thermometer className="h-3.5 w-3.5 text-[#087E83]" />
                    {Math.round(weatherMeta.tempMinC)}°C – {Math.round(weatherMeta.tempMaxC)}°C
                  </span>
                  {(weatherMeta.rainProbabilityMax != null || weatherMeta.precipitationMm != null) && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#F8FAFC] border border-slate-100 px-2.5 py-1">
                      <Droplets className="h-3.5 w-3.5 text-sky-600" />
                      {weatherMeta.rainProbabilityMax != null
                        ? `${Math.round(weatherMeta.rainProbabilityMax)}% rain chance`
                        : `${weatherMeta.precipitationMm} mm/day avg`}
                    </span>
                  )}
                  {weatherMeta.uvIndexMax != null && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#F8FAFC] border border-slate-100 px-2.5 py-1">
                      <Sun className="h-3.5 w-3.5 text-amber-500" />
                      UV {weatherMeta.uvIndexMax}
                    </span>
                  )}
                  {weatherMeta.windSpeedMaxKmh != null && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#F8FAFC] border border-slate-100 px-2.5 py-1">
                      <Wind className="h-3.5 w-3.5 text-slate-500" />
                      {Math.round(weatherMeta.windSpeedMaxKmh)} km/h
                    </span>
                  )}
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-3">
                {!isReadOnly && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={refreshing}
                    onClick={handleRefresh}
                    iconLeft={<RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />}
                  >
                    Refresh Weather &amp; Packing
                  </Button>
                )}
                {weatherMeta.attribution && (
                  <span className="text-[11px] text-slate-400">
                    Data: {weatherMeta.attribution}
                  </span>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="font-display text-2xl font-extrabold text-[#087E83]">
                {progress}%
              </span>
              <p className="text-xs text-slate-400">
                {packedCount}/{items.length} packed
              </p>
            </div>
          </div>

          <div className="mt-5">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#087E83] to-[#65B9D2] transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        </div>

        {/* Quick Add Form */}
        {isReadOnly ? (
          <div className="lg:col-span-5 rounded-3xl border border-slate-200/80 bg-slate-50 p-6 shadow-soft flex flex-col justify-center">
            <h4 className="font-display text-sm font-bold text-[#172B4D]">Packing List Archived</h4>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              This trip is completed. Your packing checklist is saved in read-only mode.
            </p>
            <label className="mt-4 flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyUnpacked}
                onChange={(e) => setOnlyUnpacked(e.target.checked)}
                className="rounded accent-[#087E83]"
              />
              Show unpacked items only
            </label>
          </div>
        ) : (
        <form
          onSubmit={handleAdd}
          className="lg:col-span-5 rounded-3xl border border-slate-100 bg-white p-6 shadow-soft space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-bold text-[#172B4D]">Add Packing Item</h4>
            <span className="text-[11px] text-slate-400">Synced with group</span>
          </div>
          <input
            type="text"
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            placeholder="e.g., Polarized sunglasses"
            disabled={adding}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#087E83] focus:outline-none disabled:opacity-60"
          />
          <div className="flex gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              disabled={adding}
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#087E83] focus:outline-none disabled:opacity-60"
            >
              {PACKING_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <Button
              type="submit"
              size="sm"
              disabled={adding}
              iconLeft={<Plus className="h-4 w-4" />}
            >
              Add
            </Button>
          </div>
          <label className="flex items-center gap-2 pt-1 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyUnpacked}
              onChange={(e) => setOnlyUnpacked(e.target.checked)}
              className="rounded accent-[#087E83]"
            />
            Show unpacked items only
          </label>
        </form>
        )}
      </div>

      {/* Categorized Checklist Grid */}
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {PACKING_CATEGORIES.map((cat) => {
          const Icon = CATEGORY_ICONS[cat] || Briefcase;
          const catItems = items.filter(
            (i) => i.category === cat && (!onlyUnpacked || !i.packed)
          );
          const catPacked = items.filter((i) => i.category === cat && i.packed).length;
          const catTotal = items.filter((i) => i.category === cat).length;

          return (
            <div
              key={cat}
              className="min-w-0 rounded-3xl border border-slate-100 bg-white p-4 sm:p-5 shadow-soft flex flex-col"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#087E83]/10 text-[#087E83]">
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <h4 className="font-display text-sm font-bold text-[#172B4D] truncate">{cat}</h4>
                </div>
                <span className="shrink-0 text-xs font-semibold text-slate-400">
                  {catPacked}/{catTotal}
                </span>
              </div>

              <div className="mt-3.5 space-y-2 flex-1 min-w-0">
                {catItems.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">
                    {onlyUnpacked && catTotal > 0
                      ? 'Everything in this category is packed!'
                      : 'No items in this category yet.'}
                  </p>
                ) : (
                  catItems.map((item) => {
                    const sourceTag = SOURCE_TAG_MAP[item.source] || SOURCE_TAG_MAP.default;
                    const isBusy = busyItemId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="group flex min-w-0 items-center justify-between gap-2 rounded-xl px-2 py-2 hover:bg-[#F8FAFC] transition-colors"
                      >
                        <button
                          type="button"
                          disabled={isReadOnly || isBusy}
                          onClick={() => handleToggle(item)}
                          className="flex flex-1 items-start gap-3 text-left min-w-0 disabled:opacity-70 disabled:cursor-default"
                        >
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                              item.packed
                                ? 'border-[#087E83] bg-[#087E83] text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {item.packed && <Check className="h-3.5 w-3.5" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className={`block break-words text-sm leading-snug ${
                                item.packed ? 'text-slate-400 line-through' : 'text-[#172B4D]'
                              }`}
                            >
                              {item.name}
                            </span>
                            <span className="mt-0.5 flex flex-wrap items-center gap-1.5 min-w-0">
                              <span
                                className={`inline-flex shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${sourceTag.classes}`}
                              >
                                {sourceTag.label}
                              </span>
                              {item.reason && (
                                <span className="break-words text-[11px] leading-tight text-slate-400">
                                  {item.reason}
                                </span>
                              )}
                            </span>
                          </span>
                        </button>
                        {!isReadOnly && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRemove(item)}
                            aria-label={`Remove ${item.name}`}
                            className="shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-all disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
