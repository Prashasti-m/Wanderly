import React from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from './DashboardLayout';
import { useTrips } from '../context/TripContext';

export default function AppLayout({ children, title, subtitle }) {
  const navigate = useNavigate();
  const { invitations = [] } = useTrips();

  return (
    <DashboardLayout
      invitationCount={invitations.length}
      onShowInvitations={() => navigate('/trips?tab=invitations')}
    >
      {title && (
        <section className="mb-5 rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_12px_34px_-24px_rgba(16,42,80,0.3)] sm:p-6">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#102A50] sm:text-[28px]">
            {title}
          </h1>
          {subtitle && <p className="mt-1 text-sm text-[#64748B]">{subtitle}</p>}
        </section>
      )}
      {children}
    </DashboardLayout>
  );
}
