import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Calendar, MapPin, CheckCircle2, Mail } from 'lucide-react';
import PublicLayout from '../layouts/PublicLayout';
import Button from '../components/Button';
import WanderlyLogo from '../assets/WanderlyLogo';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { tripService } from '../services/tripService';
import { formatDateRange } from '../utils/formatters';

export default function InvitationAcceptPage() {
  const { token } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, isLoading: authLoading, logout } = useAuth();
  const { showToast } = useToast();
  const [invitation, setInvitation] = useState(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isAccepting, setIsAccepting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!isAuthenticated || !token) {
      setInvitation(null);
      setError('');
      return undefined;
    }

    setIsLoading(true);
    setError('');
    tripService.getInvitation(token)
      .then((data) => {
        if (!cancelled) setInvitation(data);
      })
      .catch((requestError) => {
        if (!cancelled) {
          setInvitation(null);
          setError(requestError.message || 'Unable to load this invitation.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => { cancelled = true; };
  }, [isAuthenticated, token, user?.id]);

  const handleAccept = async () => {
    setIsAccepting(true);
    setError('');
    try {
      const result = await tripService.acceptInvitation(token);
      showToast(result.alreadyAccepted ? 'You have already joined this trip.' : 'You joined the trip!');
      navigate(
        result.preferencesSubmitted
          ? `/trips/${result.tripId}`
          : `/trips/${result.tripId}/preferences`,
        { replace: true }
      );
    } catch (acceptError) {
      setError(acceptError.message || 'Unable to accept this invitation.');
    } finally {
      setIsAccepting(false);
    }
  };

  const authRedirectState = { from: { pathname: location.pathname, search: location.search } };

  return (
    <PublicLayout>
      <section className="mx-auto flex min-h-[65vh] max-w-xl items-center px-4 py-12">
        <div className="w-full rounded-3xl border border-slate-100 bg-white p-7 shadow-card sm:p-9">
          <div className="mb-6 flex justify-center"><WanderlyLogo showTagline /></div>

          {authLoading ? (
            <div className="flex justify-center py-8"><div className="h-8 w-8 animate-spin rounded-full border-2 border-[#087E83] border-t-transparent" /></div>
          ) : !isAuthenticated ? (
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#087E83]/10 text-[#087E83]"><Mail className="h-7 w-7" /></div>
              <h1 className="mt-5 font-display text-2xl font-extrabold text-[#172B4D]">You’re invited to a trip</h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">Sign in or create a Wanderly account with the Gmail address this invitation was sent to. No separate email code is needed.</p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <Link to="/login" state={authRedirectState}><Button className="w-full">Sign In</Button></Link>
                <Link to="/signup" state={authRedirectState}><Button variant="outline" className="w-full">Create Account</Button></Link>
              </div>
            </div>
          ) : isLoading ? (
            <div className="flex flex-col items-center gap-3 py-8">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#087E83] border-t-transparent" />
              <p className="text-sm text-slate-500">Checking your invitation...</p>
            </div>
          ) : error ? (
            <div className="text-center">
              <h1 className="font-display text-2xl font-extrabold text-[#172B4D]">Invitation unavailable</h1>
              <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>
              {error.toLowerCase().includes('gmail address') && (
                <Button variant="outline" className="mt-5" onClick={() => logout(`/invitations/${token}`)}>Switch Account</Button>
              )}
            </div>
          ) : invitation ? (
            <div className="text-center">
              {invitation.invitation.status === 'Accepted' ? (
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600"><CheckCircle2 className="h-7 w-7" /></div>
              ) : (
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#087E83]/10 text-[#087E83]"><Mail className="h-7 w-7" /></div>
              )}
              <h1 className="mt-5 font-display text-2xl font-extrabold text-[#172B4D]">
                {invitation.invitation.status === 'Accepted' ? 'You’ve joined this trip' : 'Join the trip'}
              </h1>
              <p className="mt-2 text-sm text-slate-600">Signed in as <span className="font-semibold text-[#172B4D]">{user.email}</span></p>
              <div className="mt-6 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-5 text-left">
                <h2 className="font-display text-lg font-bold text-[#172B4D]">{invitation.trip.name}</h2>
                <p className="mt-2 flex items-center gap-2 text-sm text-[#087E83]"><MapPin className="h-4 w-4" />{invitation.trip.destination}</p>
                <p className="mt-1.5 flex items-center gap-2 text-sm text-slate-600"><Calendar className="h-4 w-4" />{formatDateRange(invitation.trip.startDate, invitation.trip.endDate)}</p>
              </div>
              <div className="mt-6">
                {invitation.invitation.status === 'Accepted' ? (
                  <Button
                    className="w-full"
                    onClick={() => navigate(
                      invitation.invitation.preferencesSubmitted
                        ? `/trips/${invitation.trip.id}`
                        : `/trips/${invitation.trip.id}/preferences`
                    )}
                  >
                    {invitation.invitation.preferencesSubmitted ? 'Open Trip' : 'Add Your Preferences'}
                  </Button>
                ) : (
                  <Button className="w-full" disabled={isAccepting} onClick={handleAccept}>
                    {isAccepting ? 'Joining...' : 'Accept Invitation'}
                  </Button>
                )}
              </div>
              {error && <p role="alert" className="mt-3 text-sm text-rose-600">{error}</p>}
            </div>
          ) : null}
        </div>
      </section>
    </PublicLayout>
  );
}
