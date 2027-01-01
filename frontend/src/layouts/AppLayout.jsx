import React from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from './DashboardLayout';
import PageHeader from '../components/PageHeader';
import { useTrips } from '../context/TripContext';

/** Signed-in screen with a title. Shares the one navigation used everywhere else. */
export default function AppLayout({ children, title, subtitle, headerActions }) {
  const navigate = useNavigate();
  const { invitations } = useTrips();

  return (
    <DashboardLayout
      invitationCount={invitations.length}
      onShowInvitations={() => navigate('/trips?tab=invitations')}
    >
      {title && (
        <PageHeader title={title} description={subtitle} actions={headerActions} className="mb-8" />
      )}
      {children}
    </DashboardLayout>
  );
}
