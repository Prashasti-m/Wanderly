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
} from 'lucide-react';
import Button from '../../components/Button';
import { PACKING_CATEGORIES } from '../../data/mockData';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';

const CATEGORY_ICONS = {
  Clothing: Shirt,
  'Travel Essentials': Briefcase,
  Electronics: Smartphone,
  'Personal Care': Sparkles,
  Documents: FileText,
};

export default function TripPackingTab({ trip }) {
  const { togglePackingItem, addPackingItem, removePackingItem } = useTrips();
  const { showToast } = useToast();
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState(PACKING_CATEGORIES[0]);
  const [onlyUnpacked, setOnlyUnpacked] = useState(false);

  const items = trip.packingList || [];
  const packedCount = items.filter((i) => i.packed).length;
  const progress = items.length > 0 ? Math.round((packedCount / items.length) * 100) : 0;

  const handleAdd = (e) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    addPackingItem(trip.id, { name: itemName, category });
    showToast(`Added "${itemName.trim()}" to ${category}`);
    setItemName('');
  };

  return (
    <div className="space-y-6">
      {/* Weather + Progress Header */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-3xl border border-slate-100 bg-white p-6 shadow-soft flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#65B9D2]/15 px-3 py-1 text-xs font-semibold text-[#087E83]">
                <CloudSun className="h-3.5 w-3.5" />
                Weather-Aware Checklist
              </span>
              <h3 className="mt-3 font-display text-lg font-bold text-[#172B4D]">
                Smart Packing List
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {trip.weatherSummary || 'Tailored to destination climate and planned activities.'}
              </p>
            </div>
            <div className="text-right">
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
        <form
          onSubmit={handleAdd}
          className="lg:col-span-5 rounded-3xl border border-slate-100 bg-white p-6 shadow-soft space-y-3"
        >
          <h4 className="font-display text-sm font-bold text-[#172B4D]">Add Packing Item</h4>
          <input
            type="text"
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            placeholder="e.g., Polarized sunglasses"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
          />
          <div className="flex gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
            >
              {PACKING_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <Button type="submit" size="sm" iconLeft={<Plus className="h-4 w-4" />}>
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
              className="rounded-3xl border border-slate-100 bg-white p-5 shadow-soft flex flex-col"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#087E83]/10 text-[#087E83]">
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <h4 className="font-display text-sm font-bold text-[#172B4D]">{cat}</h4>
                </div>
                <span className="text-xs font-semibold text-slate-400">
                  {catPacked}/{catTotal}
                </span>
              </div>

              <div className="mt-3.5 space-y-2 flex-1">
                {catItems.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">
                    {onlyUnpacked && catTotal > 0
                      ? 'Everything in this category is packed!'
                      : 'No items in this category yet.'}
                  </p>
                ) : (
                  catItems.map((item) => (
                    <div
                      key={item.id}
                      className="group flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 hover:bg-[#F8FAFC] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => togglePackingItem(trip.id, item.id)}
                        className="flex flex-1 items-center gap-3 text-left min-w-0"
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                            item.packed
                              ? 'border-[#087E83] bg-[#087E83] text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {item.packed && <Check className="h-3.5 w-3.5" />}
                        </span>
                        <span
                          className={`truncate text-sm ${
                            item.packed ? 'text-slate-400 line-through' : 'text-[#172B4D]'
                          }`}
                        >
                          {item.name}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removePackingItem(trip.id, item.id)}
                        aria-label={`Remove ${item.name}`}
                        className="opacity-0 group-hover:opacity-100 rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-all"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
