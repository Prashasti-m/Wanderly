import React, { useMemo, useState } from 'react';
import {
  Plus,
  Check,
  Trash2,
  Shirt,
  Briefcase,
  Smartphone,
  FileText,
  RefreshCw,
  Droplets,
  Thermometer,
  Sun,
  Wind,
} from 'lucide-react';
import Button from '../../components/Button';
import PhotoFade from '../../components/PhotoFade';
import { PACKING_CATEGORIES } from '../../data/mockData';
import { getTripPhotos } from '../../data/photoLibrary';
import { useFlip } from '../../hooks/useFlip';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';

const WEATHER_NOTES = {
  live_forecast: 'From the live forecast.',
  mixed_forecast_and_seasonal: 'From the forecast and past years.',
  historical_seasonal_average: 'From the average of past years.',
  unavailable: 'The forecast is not out yet, so this is a general guide.',
};

const CATEGORY_ICONS = {
  Clothing: Shirt,
  'Travel Essentials': Briefcase,
  Electronics: Smartphone,
  'Personal Care': Droplets,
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
  const weatherMeta = trip.weatherMeta || {};
  const photos = useMemo(() => getTripPhotos(trip, { width: 1600, max: 4 }), [trip]);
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

  const left = items.length - packedCount;
  const groups = PACKING_CATEGORIES.map((name) => ({ name, all: items.filter((item) => item.category === name) }))
    .filter((group) => group.all.length)
    .map((group) => ({
      ...group,
      shown: group.all.filter((item) => !onlyUnpacked || !item.packed).sort((a, b) => Number(a.packed) - Number(b.packed)),
    }));
  const flip = useFlip(groups.map((group) => group.shown.map((item) => item.id).join()).join('|'));
  const rain = weatherMeta.rainProbabilityMax != null
    ? `${Math.round(weatherMeta.rainProbabilityMax)}%`
    : weatherMeta.precipitationMm != null ? `${weatherMeta.precipitationMm} mm` : null;
  const weather = [
    hasTemps && [Thermometer, 'Temperature', `${Math.round(weatherMeta.tempMinC)}° to ${Math.round(weatherMeta.tempMaxC)}°`],
    rain && [Droplets, 'Chance of rain', rain],
    weatherMeta.uvIndexMax != null && [Sun, 'Sun strength', `UV ${weatherMeta.uvIndexMax}`],
    weatherMeta.windSpeedMaxKmh != null && [Wind, 'Wind', `${Math.round(weatherMeta.windSpeedMaxKmh)} km/h`],
  ].filter(Boolean);

  return (
    <div className="space-y-5 sm:space-y-8">
      <section className="relative isolate overflow-hidden rounded-3xl bg-navy text-white shadow-card">
        <div className="absolute inset-0 -z-10">
          <PhotoFade photos={photos} eager />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(15,33,56,0.93)_10%,rgba(15,33,56,0.74)_60%,rgba(15,33,56,0.5))]" />
        </div>
        <div className="grid gap-x-12 gap-y-5 p-4 sm:gap-y-8 sm:p-9 lg:grid-cols-[7fr_5fr] lg:items-end">
          <div>
            <h2 className="tnum text-[1.75rem] sm:text-[clamp(2.5rem,6.4vw,5rem)] font-bold leading-[0.95] tracking-[-0.045em]">
              {!items.length ? 'Nothing on the list yet' : left ? `${left} ${left === 1 ? 'thing' : 'things'} left to pack` : 'All packed'}
            </h2>
            <p className="tnum mt-2 text-[15px] text-pale sm:mt-4 sm:text-lg">{packedCount} of {items.length} in the bag, shared by the whole group.</p>
          </div>
          {weather.length > 0 && (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:gap-y-5">
              {weather.map(([Icon, term, detail]) => (
                <div key={term}>
                  <dt className="flex items-center gap-2 text-[15px] text-pale"><Icon className="h-4 w-4" />{term}</dt>
                  <dd className="tnum mt-0.5 text-lg font-bold sm:text-2xl tracking-[-0.03em]">{detail}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="lg:col-span-2">
            <div role="progressbar" aria-label="Packed" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={packedCount} className="flex gap-1.5">
              {items.map((item, index) => (
                <span key={item.id} className="relative h-2.5 flex-1 sm:h-4 overflow-hidden rounded bg-white/20">
                  <span className={`absolute inset-0 bg-sky transition-transform duration-300 [transition-timing-function:var(--ease-out)] ${index < packedCount ? '' : '-translate-x-full'}`} />
                </span>
              ))}
            </div>
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-[0.875rem] sm:mt-5 sm:text-[15px]">
              <p className="max-w-[60ch] text-pale">
                {trip.weatherSummary || 'Matched to the climate and your plans.'} {WEATHER_NOTES[weatherMeta.source] || WEATHER_NOTES.unavailable}
              </p>
              {!isReadOnly && (
                <Button variant="inverse" disabled={refreshing} onClick={handleRefresh} iconLeft={<RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />}>
                  Refresh forecast
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        {!isReadOnly && (
          <form onSubmit={handleAdd} className="grid min-w-0 flex-1 basis-[30rem] grid-cols-[minmax(0,1fr)_auto] gap-2.5 sm:grid-cols-[minmax(0,1fr)_13rem_auto]">
            <input
              type="text"
              value={itemName}
              onChange={(event) => setItemName(event.target.value)}
              placeholder="What else? Sunglasses, a book"
              aria-label="Thing to pack"
              disabled={adding}
              className="field max-sm:col-span-2 disabled:opacity-60"
            />
            <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Where it belongs" disabled={adding} className="field disabled:opacity-60">
              {PACKING_CATEGORIES.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
            <Button type="submit" disabled={adding} iconLeft={<Plus className="h-4 w-4" />}>Add</Button>
          </form>
        )}
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] font-medium">
          <input type="checkbox" checked={onlyUnpacked} onChange={(event) => setOnlyUnpacked(event.target.checked)} className="h-5 w-5 rounded accent-action" />
          Only what is left
        </label>
      </div>

      <div className="grid items-start gap-x-6 gap-y-4 sm:gap-y-6 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((group) => {
          const Icon = CATEGORY_ICONS[group.name] || Briefcase;
          const packed = group.all.filter((item) => item.packed).length;
          const finished = packed === group.all.length;
          return (
            <section key={group.name} className="panel overflow-hidden">
              <h3 className={`flex items-center gap-3 px-4 py-3 text-lg sm:px-5 sm:py-4 sm:text-xl font-bold tracking-[-0.025em] transition-colors duration-200 ${finished ? 'bg-pale' : ''}`}>
                <Icon className="h-5 w-5 text-action" />
                <span className="min-w-0 flex-1 truncate">{group.name}</span>
                <span className="tnum text-base font-semibold tracking-normal text-muted">{finished ? 'Done' : `${packed} of ${group.all.length}`}</span>
              </h3>
              <ul className="px-2 pb-2">
                {group.shown.map((item) => (
                  <li key={item.id} ref={flip(item.id)} className="group flex items-stretch rounded-xl bg-white hover:bg-wash">
                    <button
                      type="button"
                      aria-pressed={Boolean(item.packed)}
                      disabled={isReadOnly || busyItemId === item.id}
                      onClick={() => handleToggle(item)}
                      className="tap flex min-h-12 min-w-0 sm:min-h-[3.25rem] flex-1 items-center gap-3.5 px-3 py-1.5 sm:py-2.5 text-left disabled:cursor-default"
                    >
                      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 transition-colors duration-150 ${item.packed ? 'border-action bg-action text-white' : 'border-slate-300 bg-white'}`}>
                        {item.packed && <Check className="h-4 w-4" strokeWidth={3} />}
                      </span>
                      <span className="min-w-0">
                        <span className={`block text-base font-medium leading-snug [overflow-wrap:anywhere] ${item.packed ? 'text-muted line-through' : 'text-ink'}`}>{item.name}</span>
                        {item.reason && !item.packed && <span className="block text-[0.875rem] leading-snug text-muted sm:text-[15px]">{item.reason}</span>}
                      </span>
                    </button>
                    {!isReadOnly && (
                      <button
                        type="button"
                        disabled={busyItemId === item.id}
                        onClick={() => handleRemove(item)}
                        aria-label={`Remove ${item.name}`}
                        className="flex w-11 shrink-0 items-center justify-center rounded-xl text-muted transition-opacity hover:text-rose-600 focus-visible:opacity-100 disabled:opacity-40 sm:opacity-0 sm:group-hover:opacity-100"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
                {!group.shown.length && <li className="px-3 pb-3 text-[15px] text-muted">Everything here is packed.</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
