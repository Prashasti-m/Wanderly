import React from 'react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

/** `overlayNav` lets the page start under the navigation, for full-bleed openings. */
export default function PublicLayout({ children, overlayNav = false }) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-paper text-ink">
      <Navbar overlay={overlayNav} />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
