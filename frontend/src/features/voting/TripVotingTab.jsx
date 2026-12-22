import React, { useState } from 'react';
import { ThumbsUp, ThumbsDown, Plus, Trophy } from 'lucide-react';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import SmartImage from '../../components/SmartImage';
import EmptyState from '../../components/EmptyState';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency } from '../../utils/formatters';

export default function TripVotingTab({ trip, readOnly = false }) {
  const { voteOnPlace, addVotingPlace } = useTrips();
  const { showToast } = useToast();
  const isReadOnly = readOnly || trip.status === 'Completed';
  const [modalOpen, setModalOpen] = useState(false);
  const [sortByTop, setSortByTop] = useState(true);
  const [workingVoteId, setWorkingVoteId] = useState('');
  const [savingSuggestion, setSavingSuggestion] = useState(false);
  const [form, setForm] = useState({
    name: '',
    category: 'Food & Culture',
    description: '',
    estimatedCost: '3500',
  });
  const [error, setError] = useState('');

  const places = [...(trip.votingPlaces || [])];
  if (sortByTop) {
    places.sort((a, b) => b.likes - b.dislikes - (a.likes - a.dislikes));
  }

  const topWinner = places[0];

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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-3xl border border-slate-100 bg-white p-5 sm:flex-row sm:items-center sm:justify-between shadow-soft">
        <div>
          <h3 className="font-display text-lg font-bold text-[#172B45]">
            Collaborative Place Voting
          </h3>
          <p className="text-xs text-slate-500">
            Vote on recommended stops so everyone’s voice shapes the final itinerary.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSortByTop((prev) => !prev)}
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              sortByTop
                ? 'border-[#397FC5]/30 bg-[#397FC5]/10 text-[#397FC5]'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            {sortByTop ? 'Sorted: Top Voted' : 'Sorted: Default'}
          </button>
          {!isReadOnly && (
            <Button
              size="sm"
              iconLeft={<Plus className="h-4 w-4" />}
              onClick={() => setModalOpen(true)}
            >
              Suggest a Place
            </Button>
          )}
        </div>
      </div>

      {/* Leading Pick Banner */}
      {topWinner && topWinner.likes > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#78B8ED]/40 bg-[#F8F9F1] px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#78B8ED] text-[#172B45]">
              <Trophy className="h-4.5 w-4.5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#123B63]">
                Group Favorite Right Now
              </p>
              <p className="text-sm font-bold text-[#172B45]">
                {topWinner.name} ({topWinner.likes} likes · {topWinner.dislikes} dislikes)
              </p>
            </div>
          </div>
          <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#397FC5]">
            Est. {formatCurrency(topWinner.estimatedCost)} / person
          </span>
        </div>
      )}

      {places.length === 0 ? (
        <EmptyState
          icon={ThumbsUp}
          title="No places suggested yet"
          description={isReadOnly ? 'No voting suggestions were recorded for this completed trip.' : 'Suggest restaurants, landmarks, or day tours for your friends to vote on.'}
          actionLabel={isReadOnly ? undefined : 'Suggest First Place'}
          onAction={isReadOnly ? undefined : () => setModalOpen(true)}
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {places.map((place) => {
            const totalVotes = place.likes + place.dislikes;
            const approvalPct = totalVotes > 0 ? Math.round((place.likes / totalVotes) * 100) : 0;

            return (
              <div
                key={place.id}
                className="flex flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-soft transition-all hover:shadow-card"
              >
                <div className="relative h-48 overflow-hidden">
                  <SmartImage
                    src={place.image}
                    alt={place.name}
                    fallbackLabel={place.name}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#172B45]/70 via-transparent to-transparent" />
                  <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between">
                    <span className="rounded-full bg-white/90 backdrop-blur-sm px-3 py-1 text-xs font-semibold text-[#397FC5]">
                      {place.category}
                    </span>
                    <span className="rounded-full bg-[#172B45]/80 px-3 py-1 text-xs font-semibold text-white">
                      {formatCurrency(place.estimatedCost)} / person
                    </span>
                  </div>
                  <h4 className="absolute bottom-3.5 left-4 right-4 font-display text-lg font-bold text-white">
                    {place.name}
                  </h4>
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <p className="text-sm leading-relaxed text-slate-600">{place.description}</p>

                  {/* Results Progress Bar */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold text-[#172B45]">
                        Group Approval: {approvalPct}%
                      </span>
                      <span className="text-slate-400">{totalVotes} total votes</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#397FC5] to-[#78B8ED] transition-all duration-300"
                        style={{ width: `${approvalPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Like / Dislike Buttons */}
                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      disabled={isReadOnly || workingVoteId === place.id}
                      onClick={() => handleVote(place, 'like')}
                      className={`inline-flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold transition-all disabled:opacity-60 disabled:cursor-not-allowed ${
                        place.userVote === 'like'
                          ? 'border-[#397FC5] bg-[#397FC5] text-white shadow-sm'
                          : 'border-slate-200 bg-[#F5F9FE] text-[#172B45] hover:border-[#397FC5]/50 hover:text-[#397FC5]'
                      }`}
                    >
                      <ThumbsUp className="h-4 w-4" />
                      <span>Yes ({place.likes})</span>
                    </button>
                    <button
                      type="button"
                      disabled={isReadOnly || workingVoteId === place.id}
                      onClick={() => handleVote(place, 'dislike')}
                      className={`inline-flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold transition-all disabled:opacity-60 disabled:cursor-not-allowed ${
                        place.userVote === 'dislike'
                          ? 'border-rose-500 bg-rose-500 text-white shadow-sm'
                          : 'border-slate-200 bg-[#F5F9FE] text-slate-600 hover:border-rose-300 hover:text-rose-600'
                      }`}
                    >
                      <ThumbsDown className="h-4 w-4" />
                      <span>Pass ({place.dislikes})</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Suggest Place Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Suggest a Place to Vote On"
        subtitle="Your friends can upvote or pass on this recommendation"
      >
        <form onSubmit={handleSuggest} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#172B45] mb-1">Place Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => {
                setForm({ ...form, name: e.target.value });
                setError('');
              }}
              placeholder="e.g., Sunset Cliffside Rooftop Bar"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172B45] mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
              >
                <option value="Food & Culture">Food &amp; Culture</option>
                <option value="Nature & Views">Nature &amp; Views</option>
                <option value="Adventure">Adventure</option>
                <option value="Art & Nightlife">Art &amp; Nightlife</option>
                <option value="Wellness & Spa">Wellness &amp; Spa</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B45] mb-1">
                Estimated Cost (₹)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.estimatedCost}
                onChange={(e) => setForm({ ...form, estimatedCost: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B45] mb-1">
              Short Description
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => {
                setForm({ ...form, description: e.target.value });
                setError('');
              }}
              placeholder="Why should the group check this out?"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
            />
          </div>

          {error && <p className="text-xs text-rose-600">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingSuggestion}>{savingSuggestion ? 'Saving...' : 'Add Suggestion'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
