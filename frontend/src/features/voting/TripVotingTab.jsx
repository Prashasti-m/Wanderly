import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Plus, ThumbsDown, ThumbsUp } from 'lucide-react';
import SectionHead from '../../components/SectionHead';
import Button from '../../components/Button';
import OptionTiles from '../../components/OptionTiles';
import Modal from '../../components/Modal';
import SmartImage from '../../components/SmartImage';
import EmptyState from '../../components/EmptyState';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';
import { useFlip } from '../../hooks/useFlip';
import { usePhone } from '../../hooks/usePhone';
import { prefersStill } from '../../hooks/useScene';
import { formatCurrency } from '../../utils/formatters';

export default function TripVotingTab({ trip, readOnly = false }) {
  const { voteOnPlace, addVotingPlace } = useTrips();
  const { showToast } = useToast();
  const isReadOnly = readOnly || trip.status === 'Completed';
  const [modalOpen, setModalOpen] = useState(false);
  const [workingVoteId, setWorkingVoteId] = useState('');
  const [savingSuggestion, setSavingSuggestion] = useState(false);
  const [form, setForm] = useState({
    name: '',
    category: 'Food & Culture',
    description: '',
    estimatedCost: '3500',
  });
  const [error, setError] = useState('');

  const handleSuggest = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.description.trim()) {
      setError('Please enter both a place name and short description.');
      return;
    }
    if (!Number.isSafeInteger(Number(form.estimatedCost)) || Number(form.estimatedCost) < 0) {
      setError('Enter an estimated cost as a whole-rupee amount.');
      return;
    }
    setSavingSuggestion(true);
    try {
      await addVotingPlace(trip.id, form);
      showToast(`Added "${form.name.trim()}" to group voting!`);
      setForm({ name: '', category: 'Food & Culture', description: '', estimatedCost: '3500' });
      setError('');
      setModalOpen(false);
    } catch (suggestError) {
      setError(suggestError.message || 'Unable to add this suggestion.');
    } finally {
      setSavingSuggestion(false);
    }
  };

  const handleVote = async (place, vote) => {
    setWorkingVoteId(place.id);
    try {
      await voteOnPlace(trip.id, place.id, vote);
    } catch (voteError) {
      showToast(voteError.message || 'Unable to save your vote.', 'error');
    } finally {
      setWorkingVoteId('');
    }
  };

  const places = [...(trip.votingPlaces || [])].sort((a, b) => b.likes - b.dislikes - (a.likes - a.dislikes));
  const people = Math.max(1, trip.members?.length || 1);
  const open = places.filter((place) => !place.userVote);
  // Start on the first place still waiting for this traveller, then stay wherever they go.
  const [currentId, setCurrentId] = useState(() => (open[0] || places[0])?.id);
  const current = places.find((place) => place.id === currentId) || places[0];
  const next = open.find((place) => place.id !== current?.id);
  const flip = useFlip(places.map((place) => place.id).join());

  // On a phone the places still waiting for a vote stand behind this one, and the next steps forward.
  const phone = usePhone();
  const behind = phone && !isReadOnly ? open.filter((place) => place.id !== current?.id).slice(0, 2) : [];
  const front = useRef(null);
  const shownId = useRef(current?.id);
  useEffect(() => {
    if (shownId.current === current?.id) return;
    shownId.current = current?.id;
    if (!phone || prefersStill()) return;
    front.current?.animate(
      [{ transform: 'perspective(900px) translate3d(0, -12px, -70px)', opacity: 0.6 }, { transform: 'perspective(900px) translate3d(0, 0, 0)', opacity: 1 }],
      { duration: 280, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
    );
  }, [current?.id, phone]);

  return (
    <div className="space-y-8">
      <SectionHead
        title={isReadOnly || !places.length ? 'Places to vote on' : open.length ? `${open.length} ${open.length === 1 ? 'place needs' : 'places need'} your vote` : 'You have voted on everything'}
        description="One vote each. The favourites shape the final plan, and you can change your mind until it is agreed."
      >
        {!isReadOnly && (
          <Button variant={places.length ? 'outline' : 'primary'} iconLeft={<Plus className="h-4 w-4" />} onClick={() => setModalOpen(true)}>
            Suggest a place
          </Button>
        )}
      </SectionHead>

      {!current ? (
        <EmptyState
          icon={ThumbsUp}
          title="No places suggested yet"
          description={isReadOnly ? 'No voting suggestions were recorded for this completed trip.' : 'Suggest restaurants, landmarks, or day tours for your friends to vote on.'}
          actionLabel={isReadOnly ? undefined : 'Suggest first place'}
          onAction={isReadOnly ? undefined : () => setModalOpen(true)}
        />
      ) : (
        <div className="relative grid gap-8 lg:grid-cols-[7fr_5fr] lg:gap-10">
          {behind.map((place, index) => (
            <span key={place.id} aria-hidden="true" className="waiting-card" style={{ '--depth': index + 1, '--room': behind.length }}>
              <SmartImage src={place.image} alt="" className="h-full w-full object-cover" />
            </span>
          )).reverse()}
          <article ref={front} aria-live="polite" style={behind.length ? { marginTop: behind.length * 12 } : undefined} className="relative overflow-hidden rounded-3xl bg-white shadow-float">
            <div className="relative h-[15rem] overflow-hidden bg-navy sm:h-[27rem]">
              <SmartImage key={current.id} src={current.image} alt="" eager className="photo-in h-full w-full object-cover" />
              <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,33,56,0.05)_30%,rgba(15,33,56,0.88))]" />
              <div className="absolute inset-x-4 bottom-4 text-white sm:inset-x-8 sm:bottom-7">
                <h3 className="text-[1.625rem] sm:text-[clamp(2rem,4.4vw,3.5rem)] font-bold leading-[0.98] tracking-[-0.04em] [overflow-wrap:anywhere]">{current.name}</h3>
                <p className="mt-1.5 max-w-[52ch] text-[15px] leading-snug sm:mt-2.5 sm:text-lg">{current.description}</p>
                <p className="tnum mt-1 text-[15px] text-pale sm:mt-2">{current.category}, about {formatCurrency(current.estimatedCost)} each</p>
              </div>
            </div>
            <div className="p-4 sm:p-6">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  aria-pressed={current.userVote === 'dislike'}
                  disabled={isReadOnly || workingVoteId === current.id}
                  onClick={() => handleVote(current, 'dislike')}
                  className={`tap flex h-14 items-center justify-center gap-3 rounded-2xl text-base sm:h-16 sm:text-lg font-bold disabled:cursor-not-allowed ${
                    current.userVote === 'dislike' ? 'bg-ink text-white' : 'bg-wash text-ink hover:bg-pale'
                  }`}
                >
                  <ThumbsDown className="h-5 w-5" />
                  <span className="tnum">Pass ({current.dislikes})</span>
                </button>
                <button
                  type="button"
                  aria-pressed={current.userVote === 'like'}
                  disabled={isReadOnly || workingVoteId === current.id}
                  onClick={() => handleVote(current, 'like')}
                  className={`tap flex h-14 items-center justify-center gap-3 rounded-2xl text-base sm:h-16 sm:text-lg font-bold disabled:cursor-not-allowed ${
                    current.userVote === 'like' ? 'bg-action text-white' : 'bg-pale text-navy hover:bg-sky/60'
                  }`}
                >
                  <ThumbsUp className="h-5 w-5" />
                  <span className="tnum">Yes ({current.likes})</span>
                </button>
              </div>
              <div className="mt-2.5 flex min-h-11 sm:mt-4 items-center justify-between gap-4">
                <p className="text-[15px] text-muted">
                  {current.userVote ? 'Your vote is in. Press it again to take it back.' : isReadOnly ? 'Voting has closed.' : 'What do you think?'}
                </p>
                {next && !isReadOnly && (
                  <Button variant={current.userVote ? 'primary' : 'ghost'} className="shrink-0" onClick={() => setCurrentId(next.id)} iconRight={<ArrowRight className="arrow-nudge h-4 w-4" />}>
                    {current.userVote ? 'Next place' : 'Skip'}
                  </Button>
                )}
              </div>
            </div>
          </article>

          <section aria-label="Standings">
            <h3 className="text-[1.375rem] sm:text-[1.75rem] font-bold leading-tight tracking-[-0.03em]">Standings</h3>
            <ol className="mt-3 space-y-2.5 sm:mt-4 sm:space-y-3">
              {places.map((place, index) => {
                const selected = place.id === current.id;
                return (
                  <li key={place.id} ref={flip(place.id)}>
                    <button
                      type="button"
                      aria-current={selected || undefined}
                      onClick={() => setCurrentId(place.id)}
                      className={`tap group grid w-full grid-cols-[1.25rem_3.75rem_minmax(0,1fr)] items-center gap-3 rounded-2xl p-2.5 pl-3.5 sm:grid-cols-[1.75rem_4.5rem_minmax(0,1fr)] sm:gap-3.5 sm:p-3 sm:pl-4 text-left ${selected ? 'bg-navy text-white shadow-card' : 'bg-white shadow-card hover:bg-pale'}`}
                    >
                      <span className="tnum text-xl font-bold sm:text-2xl tracking-[-0.03em]">{index + 1}</span>
                      <span className="block h-[3.75rem] sm:h-[4.5rem] overflow-hidden rounded-xl bg-pale">
                        <SmartImage src={place.image} alt="" className="photo-zoom h-full w-full object-cover" />
                      </span>
                      <span className="min-w-0 pr-1">
                        <span className="block truncate text-base font-semibold leading-tight">{place.name}</span>
                        <span aria-hidden="true" className={`mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full ${selected ? 'bg-white/20' : 'bg-line'}`}>
                          <span className={`h-full origin-left transition-[width] duration-300 ${selected ? 'bg-sky' : 'bg-action'}`} style={{ width: `${(place.likes / people) * 100}%` }} />
                          <span className={`h-full transition-[width] duration-300 ${selected ? 'bg-white/60' : 'bg-slate-400'}`} style={{ width: `${(place.dislikes / people) * 100}%` }} />
                        </span>
                        <span className={`tnum mt-1.5 flex justify-between gap-2 text-sm ${selected ? 'text-pale' : 'text-muted'}`}>
                          <span>{place.likes} yes, {place.dislikes} pass</span>
                          <span className="font-semibold">{place.userVote === 'like' ? 'You said yes' : place.userVote === 'dislike' ? 'You passed' : isReadOnly ? '' : 'Your turn'}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
      )}

      {/* Suggest Place Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Suggest a place"
              >
        <form onSubmit={handleSuggest} className="space-y-6">
          <div>
            <label className="field-label">Place name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => {
                setForm({ ...form, name: e.target.value });
                setError('');
              }}
              placeholder="e.g., Sunset Cliffside Rooftop Bar"
              className="field"
            />
          </div>

          <OptionTiles
            label="Category"
            columns="grid-cols-2 sm:grid-cols-3"
            options={['Food & Culture', 'Nature & Views', 'Adventure', 'Art & Nightlife', 'Wellness & Spa'].map((name) => ({ value: name, label: name }))}
            value={form.category}
            onChange={(category) => setForm({ ...form, category })}
          />

          <div>
            <label htmlFor="suggest-cost" className="field-label">About how much each? (₹)</label>
            <input id="suggest-cost" type="number" inputMode="decimal" min="0" step="1" value={form.estimatedCost} onChange={(e) => setForm({ ...form, estimatedCost: e.target.value })} className="field" />
          </div>

          <div>
            <label className="field-label">
              Why go?
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => {
                setForm({ ...form, description: e.target.value });
                setError('');
              }}
              placeholder="Why should the group check this out?"
              className="field"
            />
          </div>

          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingSuggestion}>{savingSuggestion ? 'Saving...' : 'Add suggestion'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
