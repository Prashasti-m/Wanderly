import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import { tripService } from '../services/tripService';
import { useAuth } from './AuthContext';
import { formatCurrency } from '../utils/formatters';

const TripContext = createContext(null);

export function TripProvider({ children }) {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();

  const [trips, setTrips] = useState([]);
  const [tripsLoading, setTripsLoading] = useState(false);
  const [tripsInitialized, setTripsInitialized] = useState(false);
  const [tripsError, setTripsError] = useState('');

  const [invitations, setInvitations] = useState([]);
  const [invitationsLoading, setInvitationsLoading] = useState(false);
  const [invitationsError, setInvitationsError] = useState('');

  const [activities, setActivities] = useState([]);
  const tripFetches = useRef(new Map());

  const refreshInvitations = useCallback(async () => {
    if (!isAuthenticated || !user) {
      setInvitations([]);
      setInvitationsError('');
      setInvitationsLoading(false);
      return [];
    }

    setInvitationsLoading(true);
    setInvitationsError('');

    try {
      const loaded = await tripService.getMyInvitations();
      setInvitations(loaded);
      return loaded;
    } catch (error) {
      setInvitationsError(error.message || 'Unable to load invitations.');
      return [];
    } finally {
      setInvitationsLoading(false);
    }
  }, [isAuthenticated, user]);

  useEffect(() => {
    let isMounted = true;

    if (authLoading) {
      setTripsLoading(true);
      setInvitationsLoading(true);
      return undefined;
    }

    if (!isAuthenticated || !user) {
      setTrips([]);
      setTripsInitialized(false);
      setInvitations([]);
      setInvitationsError('');
      setInvitationsLoading(false);
      setActivities([]);
      setTripsError('');
      setTripsLoading(false);
      return undefined;
    }

    setInvitations([]);
    setInvitationsError('');
    setInvitationsLoading(true);
    setActivities(tripService.getActivities(user.id));
    setTripsInitialized(false);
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
          setTripsInitialized(true);
        }
      });

    tripService
      .getMyInvitations()
      .then((loadedInvitations) => {
        if (isMounted) {
          setInvitations(loadedInvitations);
        }
      })
      .catch((error) => {
        if (isMounted) {
          setInvitations([]);
          setInvitationsError(
            error.message || 'Unable to load your invitations.'
          );
        }
      })
      .finally(() => {
        if (isMounted) {
          setInvitationsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [authLoading, isAuthenticated, user?.id]);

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

  const createTrip = async (formData, options = {}) => {
    const newTrip = await tripService.createTrip(formData, options);

    setTrips((prev) => [
      newTrip,
      ...prev.filter((t) => t.id !== newTrip.id),
    ]);

    prependActivity(
      'created a new group trip',
      newTrip.destination,
      newTrip.name,
      'trip'
    );

    return newTrip;
  };

  const fetchTripById = useCallback((tripId) => {
    const currentFetch = tripFetches.current.get(tripId);

    if (currentFetch) return currentFetch;

    const tripFetch = tripService
      .getTripById(tripId)
      .then((trip) => {
        if (trip) {
          setTrips((prev) => {
            const existing = prev.find((item) => item.id === trip.id);

            if (!existing) return [trip, ...prev];

            if (JSON.stringify(existing) === JSON.stringify(trip)) {
              return prev;
            }

            return prev.map((item) =>
              item.id === trip.id ? trip : item
            );
          });
        }

        return trip;
      })
      .finally(() => {
        if (tripFetches.current.get(tripId) === tripFetch) {
          tripFetches.current.delete(tripId);
        }
      });

    tripFetches.current.set(tripId, tripFetch);

    return tripFetch;
  }, []);

  // Refresh trips whose itineraries are generating in the background.
  const generatingTripIds = trips
    .filter((trip) =>
      ['pending', 'running'].includes(trip.generation?.status)
    )
    .map((trip) => trip.id)
    .join(',');

  useEffect(() => {
    if (!generatingTripIds) return undefined;

    const ids = generatingTripIds.split(',');

    const intervalId = setInterval(() => {
      ids.forEach((id) => fetchTripById(id).catch(() => {}));
    }, 4000);

    return () => clearInterval(intervalId);
  }, [generatingTripIds, fetchTripById]);

  const getTripById = (tripId) =>
    trips.find((t) => t.id === tripId) || null;

  const updateTrip = (tripId, updater) => {
    setTrips((prev) =>
      prev.map((trip) => {
        if (trip.id !== tripId) return trip;

        return typeof updater === 'function'
          ? updater(trip)
          : { ...trip, ...updater };
      })
    );
  };

  const deleteTrip = async (tripId) => {
    const targetTrip = trips.find((t) => t.id === tripId);

    await tripService.deleteTrip(tripId);

    setTrips((prev) => prev.filter((t) => t.id !== tripId));

    if (targetTrip) {
      prependActivity(
        'permanently deleted trip',
        targetTrip.name,
        targetTrip.name,
        'trip'
      );
    }
  };

  const archiveTrip = async (tripId) => {
    const updatedTrip = await tripService.archiveTrip(tripId);

    mergeTripPreservingInvites(tripId, updatedTrip);

    prependActivity(
      'archived completed trip',
      updatedTrip.name,
      updatedTrip.name,
      'trip'
    );

    return updatedTrip;
  };

  const duplicateTrip = async (tripId, payload = {}) => {
    const newTrip = await tripService.duplicateTrip(tripId, payload);

    setTrips((prev) => [
      newTrip,
      ...prev.filter((t) => t.id !== newTrip.id),
    ]);

    prependActivity(
      'duplicated trip as draft',
      newTrip.name,
      newTrip.name,
      'trip'
    );

    return newTrip;
  };

  const acceptInvitation = async (inviteId) => {
    const invite = invitations.find((inv) => inv.id === inviteId);

    const result = await tripService.acceptMyInvitation(inviteId);

    setInvitations((prev) =>
      prev.filter((inv) => inv.id !== inviteId)
    );

    let joinedTrip = null;

    try {
      joinedTrip = await fetchTripById(result.tripId);
    } catch {
      joinedTrip = null;
    }

    const tripLabel =
      joinedTrip?.name || invite?.tripName || 'a trip';

    prependActivity(
      result.alreadyAccepted ? 'opened joined trip' : 'joined trip',
      tripLabel,
      tripLabel,
      'invite'
    );

    return {
      ...result,
      trip: joinedTrip,
    };
  };

  const declineInvitation = async (inviteId) => {
    const invite = invitations.find((inv) => inv.id === inviteId);

    await tripService.declineMyInvitation(inviteId);

    setInvitations((prev) =>
      prev.filter((inv) => inv.id !== inviteId)
    );

    if (invite) {
      prependActivity(
        'declined invitation for',
        invite.tripName,
        invite.tripName,
        'invite'
      );
    }
  };

  const retryTripGeneration = async (tripId) => {
    const updatedTrip = await tripService.retryTripGeneration(tripId);

    setTrips((previous) =>
      previous.map((item) =>
        item.id === tripId
          ? {
              ...item,
              ...updatedTrip,
              invitations: item.invitations || [],
            }
          : item
      )
    );

    return updatedTrip;
  };

  const refreshTrip = async (tripId) => {
    const trip = await tripService.getTripById(tripId);

    setTrips((prev) =>
      prev.map((item) => (item.id === tripId ? trip : item))
    );

    return trip;
  };

  const inviteMemberToTrip = async (tripId, email) => {
    const trip = getTripById(tripId);

    const invitation = await tripService.inviteMemberToTrip(
      tripId,
      email
    );

    await refreshTrip(tripId);

    if (trip) {
      prependActivity('invited', email, trip.name, 'invite');
    }

    return invitation;
  };

  const removeTripInvitation = async (tripId, invitationId) => {
    await tripService.removeTripInvitation(tripId, invitationId);

    return refreshTrip(tripId);
  };

  const resendTripInvitation = async (tripId, invitationId) => {
    const invitation = await tripService.resendTripInvitation(
      tripId,
      invitationId
    );

    await refreshTrip(tripId);

    return invitation;
  };

  const voteOnPlace = async (tripId, placeId, voteType) => {
    const trip = getTripById(tripId);

    if (!trip) return;

    const place = trip.votingPlaces.find((p) => p.id === placeId);

    if (!place) return;

    const vote = place.userVote === voteType ? null : voteType;

    const updatedTrip = await tripService.voteOnPlace(
      tripId,
      placeId,
      vote
    );

    setTrips((previous) =>
      previous.map((item) =>
        item.id === tripId ? { ...item, ...updatedTrip } : item
      )
    );

    if (place) {
      prependActivity('voted on', place.name, trip.name, 'vote');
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

    setTrips((previous) =>
      previous.map((item) =>
        item.id === tripId ? { ...item, ...updatedTrip } : item
      )
    );

    prependActivity(
      'suggested a place:',
      placePayload.name.trim(),
      trip.name,
      'vote'
    );

    return updatedTrip;
  };

  // Expense functions - resolved merge conflict.
  const addExpense = async (tripId, expensePayload) => {
    const trip = getTripById(tripId);

    const { trip: updatedTrip, expense } =
      await tripService.addExpense(tripId, {
        title: expensePayload.title.trim(),
        category: expensePayload.category,
        amount: Number(expensePayload.amount),
        paidById: expensePayload.paidById,
        splitAmongIds:
          expensePayload.splitAmongIds?.length > 0
            ? expensePayload.splitAmongIds
            : (trip?.members || []).map((m) => m.id),
        date:
          expensePayload.date ||
          new Date().toISOString().slice(0, 10),
      });

    mergeTripPreservingInvites(tripId, updatedTrip);

    if (trip && expense) {
      prependActivity(
        `added ${formatCurrency(expense.amount)} expense for`,
        expense.title,
        trip.name,
        'expense'
      );
    }

    return expense;
  };

  const updateExpense = async (
    tripId,
    expenseId,
    expensePayload
  ) => {
    const trip = getTripById(tripId);

    const { trip: updatedTrip, expense } =
      await tripService.updateExpense(
        tripId,
        expenseId,
        {
          title: expensePayload.title.trim(),
          category: expensePayload.category,
          amount: Number(expensePayload.amount),
          paidById: expensePayload.paidById,
          splitAmongIds:
            expensePayload.splitAmongIds?.length > 0
              ? expensePayload.splitAmongIds
              : (trip?.members || []).map((m) => m.id),
          date:
            expensePayload.date ||
            new Date().toISOString().slice(0, 10),
        }
      );

    mergeTripPreservingInvites(tripId, updatedTrip);

    if (trip && expense) {
      prependActivity(
        `updated ${formatCurrency(expense.amount)} expense for`,
        expense.title,
        trip.name,
        'expense'
      );
    }

    return expense;
  };

  const deleteExpense = async (tripId, expenseId) => {
    const updatedTrip = await tripService.deleteExpense(
      tripId,
      expenseId
    );

    mergeTripPreservingInvites(tripId, updatedTrip);

    return updatedTrip;
  };

  const regenerateItinerary = async (tripId, options = {}) => {
    const updatedTrip = await tripService.generateItinerary(
      tripId,
      options
    );

    setTrips((previous) =>
      previous.map((item) =>
        item.id === tripId ? { ...item, ...updatedTrip } : item
      )
    );

    const trip = getTripById(tripId);

    if (trip) {
      prependActivity(
        'generated a group itinerary for',
        trip.name,
        trip.name,
        'itinerary'
      );
    }

    return updatedTrip;
  };

  const updateTripDetails = async (tripId, payload) => {
    const result = await tripService.updateTripDetails(
      tripId,
      payload
    );

    setTrips((previous) =>
      previous.map((item) =>
        item.id === tripId
          ? { ...item, ...result.trip }
          : item
      )
    );

    if (result.regenerated) {
      prependActivity(
        'updated trip details & regenerated itinerary for',
        result.trip.destination,
        result.trip.name,
        'itinerary'
      );
    } else {
      prependActivity(
        'updated trip details for',
        result.trip.destination,
        result.trip.name,
        'trip'
      );
    }

    return result;
  };

  const reopenItinerary = async (tripId) => {
    const updatedTrip = await tripService.reopenItinerary(tripId);

    setTrips((previous) =>
      previous.map((item) =>
        item.id === tripId ? { ...item, ...updatedTrip } : item
      )
    );

    const trip = getTripById(tripId);

    if (trip) {
      prependActivity(
        'reopened finalized itinerary for',
        trip.name,
        trip.name,
        'itinerary'
      );
    }

    return updatedTrip;
  };

  const markTripNotificationsRead = async (
    tripId,
    notificationId = ''
  ) => {
    const updatedTrip = await tripService.markTripNotificationsRead(
      tripId,
      notificationId
    );

    setTrips((previous) =>
      previous.map((item) =>
        item.id === tripId ? { ...item, ...updatedTrip } : item
      )
    );

    return updatedTrip;
  };

  const approveItinerary = async (tripId) => {
    const updatedTrip = await tripService.approveItinerary(tripId);

    setTrips((previous) =>
      previous.map((item) =>
        item.id === tripId ? { ...item, ...updatedTrip } : item
      )
    );

    return updatedTrip;
  };

  const addItineraryActivity = async (
    tripId,
    dayNumber,
    activityPayload
  ) => {
    const trip = getTripById(tripId);

    if (!trip) return;

    const updatedTrip = await tripService.addItineraryActivity(
      tripId,
      {
        day: Number(dayNumber),
        slot: activityPayload.slot,
        title: activityPayload.title.trim(),
        location: activityPayload.location.trim(),
        description: activityPayload.description?.trim() || '',
        cost: Number(activityPayload.cost) || 0,
        visitDurationMinutes:
          Number(activityPayload.visitDurationMinutes) || 120,
      }
    );

    setTrips((previous) =>
      previous.map((item) =>
        item.id === tripId ? { ...item, ...updatedTrip } : item
      )
    );

    prependActivity(
      'added itinerary stop',
      activityPayload.title,
      trip.name,
      'itinerary'
    );

    return updatedTrip;
  };

  const analyzeWeatherImpact = async (tripId, options = {}) => {
    return tripService.analyzeWeatherImpact(tripId, options);
  };

  const replanItinerary = async (tripId, options = {}) => {
    return tripService.replanItinerary(tripId, options);
  };

  const applyItineraryReplan = async (
    tripId,
    acceptedChanges
  ) => {
    const data = await tripService.applyItineraryReplan(
      tripId,
      acceptedChanges
    );

    if (data?.trip) {
      mergeTripPreservingInvites(tripId, data.trip);

      prependActivity(
        'replanned weather-affected activities for',
        data.trip.destination,
        data.trip.name,
        'itinerary'
      );
    }

    return data;
  };

  const mergeTripPreservingInvites = (tripId, updatedTrip) => {
    setTrips((prev) =>
      prev.map((item) =>
        item.id === tripId
          ? {
              ...updatedTrip,
              invitations: item.invitations || [],
            }
          : item
      )
    );
  };

  const togglePackingItem = async (
    tripId,
    itemId,
    nextPacked
  ) => {
    const currentTrip = trips.find((t) => t.id === tripId);

    const currentItem = currentTrip?.packingList?.find(
      (i) => i.id === itemId
    );

    const targetPacked =
      typeof nextPacked === 'boolean'
        ? nextPacked
        : !currentItem?.packed;

    // Optimistic toggle with rollback on failure.
    updateTrip(tripId, (t) => ({
      ...t,
      packingList: (t.packingList || []).map((item) =>
        item.id === itemId
          ? { ...item, packed: targetPacked }
          : item
      ),
    }));

    try {
      const updated = await tripService.togglePackingItem(
        tripId,
        itemId,
        targetPacked
      );

      mergeTripPreservingInvites(tripId, updated);

      return updated;
    } catch (error) {
      if (currentItem) {
        updateTrip(tripId, (t) => ({
          ...t,
          packingList: (t.packingList || []).map((item) =>
            item.id === itemId
              ? { ...item, packed: currentItem.packed }
              : item
          ),
        }));
      }

      throw error;
    }
  };

  const addPackingItem = async (
    tripId,
    { name, category }
  ) => {
    const updated = await tripService.addPackingItem(tripId, {
      name: name.trim(),
      category,
    });

    mergeTripPreservingInvites(tripId, updated);

    return updated;
  };

  const removePackingItem = async (tripId, itemId) => {
    const updated = await tripService.removePackingItem(
      tripId,
      itemId
    );

    mergeTripPreservingInvites(tripId, updated);

    return updated;
  };

  const refreshPackingList = async (
    tripId,
    options = { enrich: true }
  ) => {
    const updated = await tripService.refreshPackingList(
      tripId,
      options
    );

    mergeTripPreservingInvites(tripId, updated);

    return updated;
  };

  const submitMemberPreferences = async (
    tripId,
    preferences
  ) => {
    const updatedTrip = await tripService.saveTripPreferences(
      tripId,
      preferences
    );

    setTrips((previous) => {
      const existing = previous.find(
        (trip) => trip.id === updatedTrip.id
      );

      const mergedTrip = {
        ...existing,
        ...updatedTrip,
        invitations: existing?.invitations || [],
      };

      return existing
        ? previous.map((trip) =>
            trip.id === updatedTrip.id ? mergedTrip : trip
          )
        : [mergedTrip, ...previous];
    });

    const trip = getTripById(tripId);

    if (trip) {
      prependActivity(
        'updated personal travel preferences for',
        trip.name,
        trip.name,
        'preference'
      );
    }

    return updatedTrip;
  };

  return (
    <TripContext.Provider
      value={{
        trips,
        tripsLoading,
        tripsInitialized,
        tripsError,

        invitations,
        invitationsLoading,
        invitationsError,
        refreshInvitations,

        activities,

        createTrip,
        retryTripGeneration,
        fetchTripById,
        getTripById,
        updateTrip,
        deleteTrip,
        archiveTrip,
        duplicateTrip,

        acceptInvitation,
        declineInvitation,
        inviteMemberToTrip,
        removeTripInvitation,
        resendTripInvitation,

        voteOnPlace,
        addVotingPlace,

        addExpense,
        updateExpense,
        deleteExpense,

        regenerateItinerary,
        updateTripDetails,
        reopenItinerary,
        markTripNotificationsRead,
        approveItinerary,
        addItineraryActivity,

        analyzeWeatherImpact,
        replanItinerary,
        applyItineraryReplan,

        togglePackingItem,
        addPackingItem,
        removePackingItem,
        refreshPackingList,

        submitMemberPreferences,
      }}
    >
      {children}
    </TripContext.Provider>
  );
}

export function useTrips() {
  const ctx = useContext(TripContext);

  if (!ctx) {
    throw new Error('useTrips must be used within TripProvider');
  }

  return ctx;
}