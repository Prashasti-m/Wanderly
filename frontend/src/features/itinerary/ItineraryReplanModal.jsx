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
} from 'lucide-react';
import Modal from '../../components/Modal';
import Button from '../../components/Button';
import Loader from '../../components/Loader';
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
      title="Replan around the weather"
      subtitle={trip ? `Reviewing weather impact for ${trip.destination}` : undefined}
      size="lg"
    >
      {loading ? (
        <div className="flex flex-col items-center py-6 text-center">
          <Loader compact title="Checking the forecast against your plan" />
          <p className="max-w-md text-base leading-relaxed text-muted">
            We&apos;re comparing your scheduled stops against the forecast for {trip?.destination}. No changes will be saved until you approve them.
          </p>
        </div>
      ) : error ? (
        <div className="space-y-4">
          <div role="alert" className="flex items-start gap-3 rounded border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <p className="font-bold">Could not generate weather replan suggestions</p>
              <p className="mt-1 text-sm leading-relaxed text-rose-700">{error}</p>
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={onKeepOriginal}>
              Keep original
            </Button>
            <Button onClick={onRetry} iconLeft={<RefreshCw className="h-4 w-4" />}>
              Try again
            </Button>
          </div>
        </div>
      ) : replanData && !replanData.weatherAvailable ? (
        <div className="space-y-4">
          <div role="status" className="flex items-start gap-3 rounded border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <CloudSun className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">Weather forecast unavailable</p>
              <p className="mt-1 text-sm leading-relaxed">{replanData.summary}</p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onKeepOriginal}>
              Keep original
            </Button>
          </div>
        </div>
      ) : replanData && suggestions.length === 0 ? (
        <div className="space-y-4">
          {replanData.weather?.weatherSummary && (
            <div className="flex items-center gap-2 rounded bg-paper px-4 py-3 text-sm font-medium text-ink">
              <CloudSun className="h-4 w-4 shrink-0 text-action" />
              <span>{replanData.weather.weatherSummary}</span>
            </div>
          )}
          <div className="flex items-start gap-3 rounded border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="font-bold">Your itinerary looks good for the forecast</p>
              <p className="mt-1 text-sm leading-relaxed text-emerald-800">
                {replanData.summary}
              </p>
            </div>
          </div>
          <div className="flex justify-end">
            <Button variant="outline" onClick={onKeepOriginal}>
              Keep original
            </Button>
          </div>
        </div>
      ) : replanData ? (
        <div className="space-y-4">
          {/* Weather summary */}
          <div className="space-y-2 rounded border border-action/15 bg-paper p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-action">
                  <CloudSun className="h-4 w-4" />
                  {replanData.weatherBasisLabel || replanData.weather?.weatherMeta?.label || 'Weather forecast'}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${
                    replanData.weatherBasis === 'live_forecast'
                      ? 'bg-emerald-100 text-emerald-800'
                      : replanData.weatherBasis === 'mixed_forecast_and_seasonal'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-pale text-navy'
                  }`}
                >
                  {replanData.weatherBasis === 'live_forecast'
                    ? 'Live forecast'
                    : replanData.weatherBasis === 'mixed_forecast_and_seasonal'
                    ? 'Mixed: Live + Seasonal Avg'
                    : 'Historical seasonal avg'}
                </span>
              </div>
              <span className="rounded bg-white px-2.5 py-0.5 text-sm font-semibold text-ink border border-line">
                {suggestions.length} suggested update{suggestions.length === 1 ? '' : 's'}
              </span>
            </div>
            {replanData.isHistoricalSeasonal && replanData.weatherBasisNote && (
              <div role="note" className="rounded border border-amber-200 bg-amber-50/90 px-3 py-2 text-sm leading-relaxed text-amber-900">
                <strong>Seasonal outlook notice:</strong> {replanData.weatherBasisNote}
              </div>
            )}
            {replanData.weather?.weatherSummary && (
              <p className="text-sm font-medium text-ink">{replanData.weather.weatherSummary}</p>
            )}
            <p className="text-sm leading-relaxed text-slate-600">{replanData.summary}</p>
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
                  className={`rounded border p-4 transition-colors ${
                    isSelected
                      ? 'border-action/40 bg-white'
                      : 'border-line bg-paper opacity-85'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-ink px-2.5 py-0.5 text-sm font-bold text-white">
                        Day {item.day}, {item.slot}
                      </span>
                      <span className="text-sm font-medium text-muted">
                        {formatDate(item.date)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2.5 py-0.5 text-sm font-semibold text-amber-800 border border-amber-200">
                        <CloudRain className="h-3 w-3 text-amber-600" />
                        {item.weatherCondition}
                      </span>
                      {item.weatherSourceLabel && (
                        <span className={`rounded-full px-2 py-0.5 text-sm font-semibold ${
                          item.weatherSource === 'historical_seasonal_average'
                            ? 'bg-pale text-navy'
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
                      className={`rounded px-3 py-1 text-sm font-semibold transition-colors ${
                        isSelected
                          ? 'bg-action/10 text-action hover:bg-slate-100 hover:text-slate-700'
                          : 'bg-slate-200 text-slate-700 hover:bg-action hover:text-white'
                      }`}
                    >
                      {isSelected ? 'Use the original instead' : 'Use the alternative'}
                    </button>
                  </div>

                  <p className="mt-2 text-sm text-slate-600">
                    <span className="font-semibold text-ink">Weather impact:</span> {item.reasonForChange}
                  </p>

                  <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-stretch">
                    {/* Original activity */}
                    <div
                      className={`rounded border p-3 ${
                        isSelected
                          ? 'border-line bg-slate-50 text-muted'
                          : 'border-emerald-300 bg-emerald-50/50 text-ink'
                      }`}
                    >
                      <p className="text-sm font-bold text-muted">
                        Original activity
                      </p>
                      <p className={`mt-1 text-sm font-bold ${isSelected ? 'line-through decoration-slate-400' : 'text-ink'}`}>
                        {orig.title}
                      </p>
                      <p className="mt-1 flex items-center gap-1 text-sm text-muted">
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span className="truncate">{orig.location}</span>
                      </p>
                      <p className="mt-1.5 text-sm font-semibold text-slate-600">
                        {formatCurrency(orig.cost || 0)}, {orig.duration}
                      </p>
                    </div>

                    <div className="hidden sm:flex items-center justify-center text-action">
                      <ArrowRight className="h-4 w-4" />
                    </div>

                    {/* Suggested alternative */}
                    <div
                      className={`rounded border p-3 ${
                        isSelected
                          ? 'border-action/30 bg-paper/60'
                          : 'border-line bg-white opacity-60'
                      }`}
                    >
                      <p className="inline-flex items-center gap-1 text-sm font-bold text-action">
                        Suggested alternative
                      </p>
                      <p className="mt-1 text-sm font-bold text-ink">{alt.title}</p>
                      <p className="mt-1 flex items-center gap-1 text-sm text-muted">
                        <MapPin className="h-3 w-3 shrink-0 text-action" />
                        <span className="truncate">{alt.location}</span>
                      </p>
                      {alt.description && (
                        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                          {alt.description}
                        </p>
                      )}
                      <p className="mt-1.5 text-sm font-semibold text-action">
                        Est. {formatCurrency(alt.estimatedCostPerPersonINR || 0)}, {alt.duration}
                      </p>
                      {alt.sourceUrl && (
                        <a
                          href={alt.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1.5 inline-flex items-center gap-1 text-sm font-semibold text-action hover:underline"
                        >
                          Verified on OpenStreetMap
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <p className="mt-2.5 rounded bg-paper px-3 py-2 text-sm leading-relaxed text-slate-600">
                    <span className="font-semibold text-ink">Why this works:</span> {item.explanation}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Approval Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-sm text-muted">
              {selectedChanges.length} of {suggestions.length} change{suggestions.length === 1 ? '' : 's'} selected. Unaffected activities remain unchanged.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" disabled={applying} onClick={onKeepOriginal}>
                Keep original
              </Button>
              <Button
                disabled={applying || selectedChanges.length === 0}
                onClick={() => onAcceptChanges(selectedChanges)}
                iconLeft={applying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              >
                {applying ? 'Updating itinerary...' : 'Accept changes'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
