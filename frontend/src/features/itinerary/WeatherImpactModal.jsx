import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  CloudSun,
  Info,
  MapPin,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import Modal from '../../components/Modal';
import Button from '../../components/Button';
import Loader from '../../components/Loader';
import { formatDate } from '../../utils/formatters';

const IMPACT_STYLES = {
  High: {
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    card: 'border-rose-200 bg-rose-50/40',
    label: 'High impact',
    icon: ShieldAlert,
  },
  Medium: {
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    card: 'border-amber-200 bg-amber-50/40',
    label: 'Medium impact',
    icon: CloudRain,
  },
  Low: {
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
    card: 'border-sky-200 bg-sky-50/35',
    label: 'Low impact',
    icon: Info,
  },
  'No impact': {
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    card: 'border-line bg-white',
    label: 'No impact',
    icon: CheckCircle2,
  },
};

export default function WeatherImpactModal({
  isOpen,
  onClose,
  trip,
  loading,
  error,
  impactData,
  isFinalized = false,
  onRetry,
  onProceedToReplan,
}) {
  const activities = impactData?.activities || [];
  const counts = impactData?.impactCounts || { high: 0, medium: 0, low: 0, noImpact: 0 };
  const affectedCount = (counts.high || 0) + (counts.medium || 0) + (counts.low || 0);
  const dailyForecasts = impactData?.weather?.daily || [];

  const activitiesByDay = activities.reduce((acc, item) => {
    const key = item.day;
    if (!acc.has(key)) acc.set(key, []);
    acc.get(key).push(item);
    return acc;
  }, new Map());

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Weather-Based activity impact analysis"
      subtitle={trip ? `Evaluating planned activities for ${trip.destination}` : undefined}
      size="lg"
    >
      {loading ? (
        <div className="flex flex-col items-center py-6 text-center">
          <Loader compact title="Reading the forecast for every stop" />
          <p className="max-w-md text-base leading-relaxed text-muted">
            Checking every scheduled stop against date-specific weather conditions for {trip?.destination}. Your itinerary will not be modified.
          </p>
        </div>
      ) : error ? (
        <div className="space-y-4">
          <div role="alert" className="flex items-start gap-3 rounded border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <p className="font-bold">Could not complete weather impact analysis</p>
              <p className="mt-1 text-sm leading-relaxed text-rose-700">{error}</p>
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button onClick={onRetry} iconLeft={<RefreshCw className="h-4 w-4" />}>
              Try again
            </Button>
          </div>
        </div>
      ) : impactData && !impactData.weatherAvailable ? (
        <div className="space-y-4">
          <div role="status" className="flex items-start gap-3 rounded border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <CloudSun className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">Weather forecast unavailable</p>
              <p className="mt-1 text-sm leading-relaxed">{impactData.summary}</p>
            </div>
          </div>
          <div className="flex justify-end">
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      ) : impactData ? (
        <div className="space-y-4">
          {/* Weather Overview & Daily Strip */}
          <div className="space-y-3 rounded border border-action/15 bg-paper p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-action">
                  <CloudSun className="h-4 w-4" />
                  {impactData.weatherBasisLabel || impactData.weather?.weatherMeta?.label || 'Open-Meteo Forecast'}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${
                    impactData.weatherBasis === 'live_forecast'
                      ? 'bg-emerald-100 text-emerald-800'
                      : impactData.weatherBasis === 'mixed_forecast_and_seasonal'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-indigo-100 text-indigo-800'
                  }`}
                >
                  {impactData.weatherBasis === 'live_forecast'
                    ? 'Live forecast'
                    : impactData.weatherBasis === 'mixed_forecast_and_seasonal'
                    ? 'Mixed: Live + Seasonal Avg'
                    : 'Historical seasonal avg'}
                </span>
              </div>
              <span className="rounded bg-white px-2.5 py-0.5 text-sm font-semibold text-ink border border-line">
                {activities.length} activit{activities.length === 1 ? 'y' : 'ies'} analyzed
              </span>
            </div>

            {impactData.isHistoricalSeasonal && impactData.weatherBasisNote && (
              <div role="note" className="rounded border border-amber-200 bg-amber-50/90 px-3 py-2 text-sm leading-relaxed text-amber-900">
                <strong>Seasonal outlook notice:</strong> {impactData.weatherBasisNote}
              </div>
            )}

            {impactData.weather?.weatherSummary && (
              <p className="text-sm font-semibold text-ink">
                {impactData.weather.weatherSummary}
              </p>
            )}

            <p className="text-sm leading-relaxed text-slate-600">{impactData.summary}</p>

            {dailyForecasts.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {dailyForecasts.map((day) => (
                  <div
                    key={day.date}
                    className="rounded border border-line bg-white px-3 py-1.5 text-sm text-ink"
                  >
                    <span className="font-bold">{formatDate(day.date)}</span>{' '}
                    <span className={`ml-1 rounded px-1.5 py-0.5 text-sm font-bold ${
                      day.source === 'historical_seasonal_average'
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}>
                      {day.source === 'historical_seasonal_average' ? 'Seasonal Avg' : 'Live'}
                    </span>
                    <span className="ml-1.5 text-slate-600">{day.condition}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Classification Summary Counters */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: 'High impact', count: counts.high || 0, cls: 'bg-rose-50 text-rose-800 border-rose-200' },
              { label: 'Medium impact', count: counts.medium || 0, cls: 'bg-amber-50 text-amber-800 border-amber-200' },
              { label: 'Low impact', count: counts.low || 0, cls: 'bg-sky-50 text-sky-800 border-sky-200' },
              { label: 'No impact', count: counts.noImpact || 0, cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
            ].map((pill) => (
              <div key={pill.label} className={`rounded border px-3 py-2.5 ${pill.cls}`}>
                <p className="text-sm font-bold opacity-80">{pill.label}</p>
                <p className="mt-0.5 text-lg font-bold">{pill.count}</p>
              </div>
            ))}
          </div>

          {/* Activity-by-Activity Breakdown */}
          <div className="space-y-4">
            {[...activitiesByDay.entries()].map(([dayNum, dayActivities]) => (
              <div key={dayNum} className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-ink">
                    Day {dayNum}, {formatDate(dayActivities[0]?.date)}
                  </h4>
                  {dayActivities[0]?.dayForecast?.condition && (
                    <span className="text-sm font-medium text-muted">
                      Forecast: {dayActivities[0].dayForecast.condition}
                    </span>
                  )}
                </div>

                <div className="space-y-2.5">
                  {dayActivities.map((item) => {
                    const style = IMPACT_STYLES[item.impactLevel] || IMPACT_STYLES['No impact'];
                    const ImpactIcon = style.icon;
                    return (
                      <div
                        key={item.activityId}
                        className={`rounded border p-4 transition-colors ${style.card}`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded bg-ink px-2.5 py-0.5 text-sm font-bold text-white">
                                {item.slot}
                              </span>
                              {item.startTime && item.endTime && (
                                <span className="text-sm font-medium text-muted">
                                  {item.startTime} – {item.endTime}
                                </span>
                              )}
                            </div>
                            <h5 className="mt-1.5 text-sm font-bold text-ink">
                              {item.title}
                            </h5>
                            <p className="mt-0.5 flex items-center gap-1 text-sm text-muted">
                              <MapPin className="h-3 w-3 shrink-0 text-action" />
                              <span className="truncate">{item.location}</span>
                            </p>
                          </div>

                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded border px-2.5 py-1 text-sm font-bold ${style.badge}`}
                          >
                            <ImpactIcon className="h-3.5 w-3.5" />
                            {style.label}
                          </span>
                        </div>

                        <div className="mt-2.5 space-y-1.5 rounded bg-white p-3 text-sm text-slate-600 border border-line">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p>
                              <span className="font-semibold text-ink">Weather:</span> {item.weatherCondition}
                            </p>
                            {item.weatherSourceLabel && (
                              <span className={`rounded-full px-2 py-0.5 text-sm font-semibold ${
                                item.weatherSource === 'historical_seasonal_average'
                                  ? 'bg-indigo-50 text-indigo-700'
                                  : 'bg-emerald-50 text-emerald-700'
                              }`}>
                                {item.weatherSourceLabel}
                              </span>
                            )}
                          </div>
                          <p>
                            <span className="font-semibold text-ink">Analysis:</span> {item.explanation}
                          </p>
                          <p>
                            <span className="font-semibold text-action">Recommended action:</span> {item.recommendedAction}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Footer: Keep As-Is / Proceed to Replan */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-sm text-muted">
              {isFinalized
                ? 'This itinerary is finalized. Reopen it first if you want to replan activities.'
                : affectedCount > 0
                ? 'Your itinerary is unchanged. You can close this and replan anytime.'
                : 'All activities look compatible with the current forecast.'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
              {!isFinalized && affectedCount > 0 && onProceedToReplan && (
                <Button
                  onClick={onProceedToReplan}
                  iconLeft={<RefreshCw className="h-4 w-4" />}
                >
                  Proceed to replan itinerary
                </Button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
