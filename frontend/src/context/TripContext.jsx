import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { tripService } from '../services/tripService';
import { useAuth } from './AuthContext';
import { formatCurrency } from '../utils/formatters';

const TripContext = createContext(null);

export function TripProvider({ children }) {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const [trips, setTrips] = useState([]);
  const [tripsLoading, setTripsLoading] = useState(false);
  const [tripsError, setTripsError] = useState('');
  const [invitations, setInvitations] = useState([]);
  const [activities, setActivities] = useState([]);

  useEffect(() => {
    let isMounted = true;

    if (authLoading) {
      setTripsLoading(true);
      return undefined;
    }

    if (!isAuthenticated || !user) {
      setTrips([]);
      setInvitations([]);
      setActivities([]);
      setTripsError('');
      setTripsLoading(false);
      return undefined;
    }

    setInvitations([]);
    setActivities(tripService.getActivities(user.id));
    setTripsLoading(true);
    setTripsError('');

    tripService
      .getTrips()
      .then((loadedTrips) => {
        if (isMounted) {
          setTrips(loadedTrips);
        }
      })
      .catch((error) => {
        if (isMounted) {
          setTrips([]);
          setTripsError(error.message || 'Unable to load your trips.');
        }
      })
      .finally(() => {
        if (isMounted) {
          setTripsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [authLoading, isAuthenticated, user?.id]);

  useEffect(() => {
    if (user?.id) {
      tripService.saveInvitations(invitations, user.id);
    }
  }, [invitations, user?.id]);

  useEffect(() => {
    if (user?.id) {
      tripService.saveActivities(activities, user.id);
    }
  }, [activities, user?.id]);

  const prependActivity = useCallback(
    (action, target, tripName, type = 'update') => {
      const actor = user?.name || 'You';
      setActivities((prev) => [
        {
          id: `log-${Date.now()}`,
          user: actor,
          action,
          target,
          tripName,
          time: 'Just now',
          type,
        },
        ...prev.slice(0, 14),
      ]);
    },
    [user]
  );

  const createTrip = async (formData) => {
    const newTrip = await tripService.createTrip(formData);
    setTrips((prev) => [newTrip, ...prev.filter((t) => t.id !== newTrip.id)]);
    prependActivity('created a new group trip', newTrip.destination, newTrip.name, 'trip');
    return newTrip;
  };

  const fetchTripById = useCallback(async (tripId) => {
    const trip = await tripService.getTripById(tripId);
    if (trip) {
      setTrips((prev) => {
        const exists = prev.some((t) => t.id === trip.id);
        return exists ? prev.map((t) => (t.id === trip.id ? trip : t)) : [trip, ...prev];
      });
    }
    return trip;
  }, []);

  const getTripById = (tripId) => trips.find((t) => t.id === tripId) || null;

  const updateTrip = (tripId, updater) => {
    setTrips((prev) =>
      prev.map((trip) => {
        if (trip.id !== tripId) return trip;
        return typeof updater === 'function' ? updater(trip) : { ...trip, ...updater };
      })
    );
  };

  const deleteTrip = (tripId) => {
    const targetTrip = trips.find((t) => t.id === tripId);
    setTrips((prev) => prev.filter((t) => t.id !== tripId));
    if (targetTrip) {
      prependActivity('archived trip', targetTrip.name, targetTrip.name, 'trip');
    }
  };

  const acceptInvitation = async () => {
    return null;
  };

  const declineInvitation = (inviteId) => {
    const invite = invitations.find((inv) => inv.id === inviteId);
    setInvitations((prev) => prev.filter((inv) => inv.id !== inviteId));
    if (invite) {
      prependActivity('declined invitation for', invite.tripName, invite.tripName, 'invite');
    }
  };

  const refreshTrip = async (tripId) => {
    const trip = await tripService.getTripById(tripId);
    setTrips((prev) => prev.map((item) => (item.id === tripId ? trip : item)));
    return trip;
  };

  const inviteMemberToTrip = async (tripId, email) => {
    const trip = getTripById(tripId);
    const invitation = await tripService.inviteMemberToTrip(tripId, email);
    await refreshTrip(tripId);
    if (trip) prependActivity('invited', email, trip.name, 'invite');
    return invitation;
  };

  const removeTripInvitation = async (tripId, invitationId) => {
    await tripService.removeTripInvitation(tripId, invitationId);
    return refreshTrip(tripId);
  };

  const resendTripInvitation = async (tripId, invitationId) => {
    const invitation = await tripService.resendTripInvitation(tripId, invitationId);
    await refreshTrip(tripId);
    return invitation;
  };

  const voteOnPlace = async (tripId, placeId, voteType) => {
    const trip = getTripById(tripId);
    if (!trip) return;
    const place = trip.votingPlaces.find((p) => p.id === placeId);
    if (!place) return;
    const vote = place.userVote === voteType ? null : voteType;
    const updatedTrip = await tripService.voteOnPlace(tripId, placeId, vote);
    setTrips((previous) => previous.map((item) => item.id === tripId ? { ...item, ...updatedTrip } : item));
    if (place) {
      prependActivity(`voted on`, place.name, trip.name, 'vote');
    }
  };

  const addVotingPlace = async (tripId, placePayload) => {
    const trip = getTripById(tripId);
    if (!trip) return;
    const updatedTrip = await tripService.addVotingPlace(tripId, {
      name: placePayload.name.trim(),
      category: placePayload.category || 'Activity',
      description: placePayload.description.trim(),
      estimatedCost: Number(placePayload.estimatedCost) || 0,
    });
    setTrips((previous) => previous.map((item) => item.id === tripId ? { ...item, ...updatedTrip } : item));
    prependActivity('suggested a place:', placePayload.name.trim(), trip.name, 'vote');
    return updatedTrip;
  };

  const addExpense = (tripId, expensePayload) => {
    const trip = getTripById(tripId);
    if (!trip) return;

    const newExpense = {
      id: `exp-${Date.now()}`,
      title: expensePayload.title.trim(),
      category: expensePayload.category,
      amount: Number(expensePayload.amount),
      paidById: expensePayload.paidById,
      splitAmongIds:
        expensePayload.splitAmongIds?.length > 0
          ? expensePayload.splitAmongIds
          : trip.members.map((m) => m.id),
      date: expensePayload.date || new Date().toISOString().slice(0, 10),
    };

    updateTrip(tripId, (t) => ({
      ...t,
      expenses: [newExpense, ...t.expenses],
    }));
    prependActivity(
      `added ${formatCurrency(newExpense.amount)} expense for`,
      newExpense.title,
      trip.name,
      'expense'
    );
  };

  const deleteExpense = (tripId, expenseId) => {
    updateTrip(tripId, (t) => ({
      ...t,
      expenses: t.expenses.filter((e) => e.id !== expenseId),
    }));
  };

  const regenerateItinerary = async (tripId, options = {}) => {
    const updatedTrip = await tripService.generateItinerary(tripId, options);
    setTrips((previous) => previous.map((item) => item.id === tripId ? { ...item, ...updatedTrip } : item));
    const trip = getTripById(tripId);
    if (trip) prependActivity('generated a group itinerary for', trip.name, trip.name, 'itinerary');
    return updatedTrip;
  };

  const approveItinerary = async (tripId) => {
    const updatedTrip = await tripService.approveItinerary(tripId);
    setTrips((previous) => previous.map((item) => item.id === tripId ? { ...item, ...updatedTrip } : item));
    return updatedTrip;
  };

  const addItineraryActivity = async (tripId, dayNumber, activityPayload) => {
    const trip = getTripById(tripId);
    if (!trip) return;
    const updatedTrip = await tripService.addItineraryActivity(tripId, {
      day: Number(dayNumber),
      slot: activityPayload.slot,
      title: activityPayload.title.trim(),
      location: activityPayload.location.trim(),
      description: activityPayload.description?.trim() || '',
      cost: Number(activityPayload.cost) || 0,
      visitDurationMinutes: Number(activityPayload.visitDurationMinutes) || 120,
    });
    setTrips((previous) => previous.map((item) => item.id === tripId ? { ...item, ...updatedTrip } : item));
    prependActivity('added itinerary stop', activityPayload.title, trip.name, 'itinerary');
    return updatedTrip;
  };

  const togglePackingItem = (tripId, itemId) => {
    updateTrip(tripId, (t) => ({
      ...t,
      packingList: t.packingList.map((item) =>
        item.id === itemId ? { ...item, packed: !item.packed } : item
      ),
    }));
  };

  const addPackingItem = (tripId, { name, category }) => {
    const newItem = {
      id: `pack-${Date.now()}`,
      name: name.trim(),
      category,
      packed: false,
    };
    updateTrip(tripId, (t) => ({
      ...t,
      packingList: [...t.packingList, newItem],
    }));
  };

  const removePackingItem = (tripId, itemId) => {
    updateTrip(tripId, (t) => ({
      ...t,
      packingList: t.packingList.filter((item) => item.id !== itemId),
    }));
  };

  const submitMemberPreferences = async (tripId, preferences) => {
    const updatedTrip = await tripService.saveTripPreferences(tripId, preferences);
    setTrips((previous) => {
      const existing = previous.find((trip) => trip.id === updatedTrip.id);
      const mergedTrip = { ...existing, ...updatedTrip, invitations: existing?.invitations || [] };
      return existing
        ? previous.map((trip) => (trip.id === updatedTrip.id ? mergedTrip : trip))
        : [mergedTrip, ...previous];
    });
    const trip = getTripById(tripId);
    if (trip) prependActivity('updated personal travel preferences for', trip.name, trip.name, 'preference');
    return updatedTrip;
  };

  return (
    <TripContext.Provider
      value={{
        trips,
        tripsLoading,
        tripsError,
        invitations,
        activities,
        createTrip,
        fetchTripById,
        getTripById,
        updateTrip,
        deleteTrip,
        acceptInvitation,
        declineInvitation,
        inviteMemberToTrip,
        removeTripInvitation,
        resendTripInvitation,
        voteOnPlace,
        addVotingPlace,
        addExpense,
        deleteExpense,
        regenerateItinerary,
        approveItinerary,
        addItineraryActivity,
        togglePackingItem,
        addPackingItem,
        removePackingItem,
        submitMemberPreferences,
      }}
    >
      {children}
    </TripContext.Provider>
  );
}

export function useTrips() {
  const ctx = useContext(TripContext);
  if (!ctx) throw new Error('useTrips must be used within TripProvider');
  return ctx;
}
