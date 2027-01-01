import React, { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useLocation, useNavigationType } from 'react-router-dom';
import Loader from './Loader';
import PageGuard from './PageGuard';
import { loadPage } from '../routes';
import { dissolve } from '../utils/glide';

const jump = (top) => window.scrollTo({ top, behavior: 'instant' });

/**
 * Changes pages calmly. The page you are on stays until the next one is ready, then dissolves
 * into it at the top; going back returns to where you were. Children receive the location to show.
 */
export default function PageStage({ children }) {
  const location = useLocation();
  const type = useNavigationType();
  const [shown, setShown] = useState(location);
  const [waiting, setWaiting] = useState('');
  const latest = useRef(location);
  const places = useRef(new Map());
  latest.current = location;

  // Tabs, filters and anchors change in place.
  const inPlace = location.pathname === shown.pathname;
  if (inPlace && location !== shown) setShown(location);

  useLayoutEffect(() => {
    if (inPlace) return undefined;
    const slow = window.setTimeout(() => setWaiting('line'), 140);
    const slower = window.setTimeout(() => setWaiting('climb'), 650);
    const place = type === 'POP' ? places.current.get(location.key) || 0 : 0;
    places.current.set(shown.key, window.scrollY);

    loadPage(location.pathname).catch(() => {}).then(() => {
      window.clearTimeout(slow);
      window.clearTimeout(slower);
      if (latest.current !== location) return;
      dissolve(() => {
        flushSync(() => {
          setShown(location);
          setWaiting('');
        });
        jump(place);
      });
    });
    return () => {
      window.clearTimeout(slow);
      window.clearTimeout(slower);
    };
  }, [location]);

  // The phone's own bar takes the colour at the top of the page.
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', shown.pathname === '/' ? '#1d5088' : '#ffffff');
  }, [shown.pathname]);

  useEffect(() => {
    window.history.scrollRestoration = 'manual';
    // Pointing at a link is enough notice to fetch its page.
    const onPoint = (event) => {
      const link = event.target.closest?.('a[href^="/"]');
      if (link) loadPage(link.pathname).catch(() => {});
    };
    document.addEventListener('pointerover', onPoint, { passive: true });
    document.addEventListener('focusin', onPoint);
    return () => {
      document.removeEventListener('pointerover', onPoint);
      document.removeEventListener('focusin', onPoint);
    };
  }, []);

  return (
    <>
      {waiting && <div role="status" aria-label="Opening the page" className="line-loader !fixed inset-x-0 top-0 z-[90] !h-[3px]" />}
      {waiting === 'climb' && <div className="loader-in fixed inset-0 z-[80] bg-paper"><Loader full title="Opening the page" /></div>}
      <PageGuard path={shown.pathname}>
        <Suspense fallback={<Loader full title="Opening the page" />}>{children(shown)}</Suspense>
      </PageGuard>
    </>
  );
}
