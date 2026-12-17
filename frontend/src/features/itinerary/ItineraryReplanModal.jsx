import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CloudRain,
  CloudSun,
  ExternalLink,
  Loader2,
  MapPin,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import Modal from '../../components/Modal';
import Button from '../../components/Button';
import { formatCurrency, formatDate } from '../../utils/formatters';

export default function ItineraryReplanModal({
  isOpen,
  onClose,
  trip,
  loading,
  error,
  replanData,
  applying,
  onRetry,
  onAcceptChanges,
  onKeepOriginal,
}) {
  const suggestions = replanData?.suggestions || [];
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    if (isOpen && suggestions.length > 0) {
      setSelectedIds(suggestions.map((item) => item.activityId));
    } else if (!isOpen) {
      setSelectedIds([]);
    }
  }, [isOpen, replanData]);

  const toggleSuggestion = (activityId) => {
    setSelectedIds((prev) =>
      prev.includes(activityId)
        ? prev.filter((id) => id !== activityId)
        : [...prev, activityId]
    );
  };

  const selectedChanges = suggestions.filter((item) => selectedIds.includes(item.activityId));

  return (
    <Modal
      isOpen={isOpen}
      onClose={applying ? () => {} : onClose}
      title="AI Weather Itinerary Replanner"
      subtitle={trip ? `Reviewing weather impact for ${trip.destination}` : undefined}
      size="lg"
    >
      {loading ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#087E83]/10 text-[#087E83]">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
          <p className="mt-4 font-display text-base font-bold text-[#172B4D]">
            Checking weather forecast &amp; analyzing activities...
          </p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
            We&apos;re comparing your scheduled stops against the forecast for {trip?.destination}. No changes will be saved until you approve them.
          </p>
        </div>
      ) : error ? (
        <div className="space-y-4">
          <div role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <p className="font-bold">Could not generate weather replan suggestions</p>
              <p className="mt-1 text-xs leading-relaxed text-rose-700">{error}</p>
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={onKeepOriginal}>
              Keep Original
            </Button>
            <Button onClick={onRetry} iconLeft={<RefreshCw className="h-4 w-4" />}>
              Try Again
            </Button>
          </div>
        </div>
      ) : replanData && !replanData.weatherAvailable ? (
        <div className="space-y-4">
          <div role="status" className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <CloudSun className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">Weather Forecast Unavailable</p>
              <p className="mt-1 text-xs leading-relaxed">{replanData.summary}</p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onKeepOriginal}>
              Keep Original
            </Button>
          </div>
        </div>
      ) : replanData && suggestions.length === 0 ? (
        <div className="space-y-4">
          {replanData.weather?.weatherSummary && (
            <div className="flex items-center gap-2 rounded-2xl bg-[#F0F9FC] px-4 py-3 text-xs font-medium text-[#172B4D]">
              <CloudSun className="h-4 w-4 shrink-0 text-[#087E83]" />
              <span>{replanData.weather.weatherSummary}</span>
            </div>
          )}
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="font-bold">Your itinerary looks good for the forecast</p>
              <p className="mt-1 text-xs leading-relaxed text-emerald-800">
                {replanData.summary}
              </p>
            </div>
          </div>
          <div className="flex justify-end">
            <Button variant="outline" onClick={onKeepOriginal}>
              Keep Original
            </Button>
          </div>
        </div>
      ) : replanData ? (
        <div className="space-y-4">
          {/* Weather & AI Summary Banner */}
          <div className="space-y-2 rounded-2xl border border-[#087E83]/15 bg-[#F0F9FC] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#087E83]">
                  <CloudSun className="h-4 w-4" />
                  {replanData.weatherBasisLabel || replanData.weather?.weatherMeta?.label || 'Weather Forecast'}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                    replanData.weatherBasis === 'live_forecast'
                      ? 'bg-emerald-100 text-emerald-800'
                      : replanData.weatherBasis === 'mixed_forecast_and_seasonal'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-indigo-100 text-indigo-800'
                  }`}
                >
                  {replanData.weatherBasis === 'live_forecast'
                    ? 'Live Forecast'
                    : replanData.weatherBasis === 'mixed_forecast_and_seasonal'
                    ? 'Mixed: Live + Seasonal Avg'
                    : 'Historical Seasonal Avg'}
                </span>
              </div>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#172B4D] border border-slate-200/80">
                {suggestions.length} suggested update{suggestions.length === 1 ? '' : 's'}
              </span>
            </div>
            {replanData.isHistoricalSeasonal && replanData.weatherBasisNote && (
              <div role="note" className="rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                <strong>Seasonal Outlook Notice:</strong> {replanData.weatherBasisNote}
              </div>
            )}
            {replanData.weather?.weatherSummary && (
              <p className="text-xs font-medium text-[#172B4D]">{replanData.weather.weatherSummary}</p>
            )}
            <p className="text-xs leading-relaxed text-slate-600">{replanData.summary}</p>
          </div>

          {/* Suggestion Comparison Cards */}
          <div className="space-y-3">
            {suggestions.map((item) => {
              const isSelected = selectedIds.includes(item.activityId);
              const orig = item.originalActivity || {};
              const alt = item.suggestedAlternative || {};
              return (
                <div
                  key={item.activityId}
                  className={`rounded-2xl border p-4 transition-all ${
                    isSelected
                      ? 'border-[#087E83]/40 bg-white shadow-soft'
                      : 'border-slate-200 bg-slate-50/70 opacity-85'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#172B4D] px-2.5 py-0.5 text-[11px] font-bold text-white">
                        Day {item.day} · {item.slot}
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        {formatDate(item.date)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200">
                        <CloudRain className="h-3 w-3 text-amber-600" />
                        {item.weatherCondition}
                      </span>
                      {item.weatherSourceLabel && (
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          item.weatherSource === 'historical_seasonal_average'
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}>
                          {item.weatherSourceLabel}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={applying}
                      onClick={() => toggleSuggestion(item.activityId)}
                      className={`rounded-xl px-3 py-1 text-xs font-semibold transition-colors ${
                        isSelected
                          ? 'bg-[#087E83]/10 text-[#087E83] hover:bg-slate-100 hover:text-slate-700'
                          : 'bg-slate-200 text-slate-700 hover:bg-[#087E83] hover:text-white'
                      }`}
                    >
                      {isSelected ? 'Keeping Alternative (Click to Keep Original)' : 'Keeping Original (Click to Accept)'}
                    </button>
                  </div>

                  <p className="mt-2 text-xs text-slate-600">
                    <span className="font-semibold text-[#172B4D]">Weather impact:</span> {item.reasonForChange}
                  </p>

                  <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-stretch">
                    {/* Original Activity */}
                    <div
                      className={`rounded-xl border p-3 ${
                        isSelected
                          ? 'border-slate-200 bg-slate-50 text-slate-500'
                          : 'border-emerald-300 bg-emerald-50/50 text-[#172B4D]'
                      }`}
                    >
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Original Activity
                      </p>
                      <p className={`mt-1 text-sm font-bold ${isSelected ? 'line-through decoration-slate-400' : 'text-[#172B4D]'}`}>
                        {orig.title}
                      </p>
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span className="truncate">{orig.location}</span>
                      </p>
                      <p className="mt-1.5 text-[11px] font-semibold text-slate-600">
                        {formatCurrency(orig.cost || 0)} · {orig.duration}
                      </p>
                    </div>

                    <div className="hidden sm:flex items-center justify-center text-[#087E83]">
                      <ArrowRight className="h-4 w-4" />
                    </div>

                    {/* Suggested Alternative */}
                    <div
                      className={`rounded-xl border p-3 ${
                        isSelected
                          ? 'border-[#087E83]/30 bg-[#F0F9FC]/60'
                          : 'border-slate-200 bg-white opacity-60'
                      }`}
                    >
                      <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#087E83]">
                        <Sparkles className="h-3 w-3" />
                        Suggested Alternative
                      </p>
                      <p className="mt-1 text-sm font-bold text-[#172B4D]">{alt.title}</p>
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                        <MapPin className="h-3 w-3 shrink-0 text-[#087E83]" />
                        <span className="truncate">{alt.location}</span>
                      </p>
                      {alt.description && (
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                          {alt.description}
                        </p>
                      )}
                      <p className="mt-1.5 text-[11px] font-semibold text-[#087E83]">
                        Est. {formatCurrency(alt.estimatedCostPerPersonINR || 0)} · {alt.duration}
                      </p>
                      {alt.sourceUrl && (
                        <a
                          href={alt.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#087E83] hover:underline"
                        >
                          Verified on OpenStreetMap
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <p className="mt-2.5 rounded-xl bg-[#F8FAFC] px-3 py-2 text-xs leading-relaxed text-slate-600">
                    <span className="font-semibold text-[#172B4D]">Why this works:</span> {item.explanation}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Approval Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-500">
              {selectedChanges.length} of {suggestions.length} change{suggestions.length === 1 ? '' : 's'} selected. Unaffected activities remain unchanged.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" disabled={applying} onClick={onKeepOriginal}>
                Keep Original
              </Button>
              <Button
                disabled={applying || selectedChanges.length === 0}
                onClick={() => onAcceptChanges(selectedChanges)}
                iconLeft={applying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              >
                {applying ? 'Updating Itinerary...' : 'Accept Changes'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
