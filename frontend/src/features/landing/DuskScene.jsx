import React, { useRef } from 'react';
import Button from '../../components/Button';
import Snow from '../../components/Snow';
import { useAuth } from '../../context/AuthContext';
import { useScene } from '../../hooks/useScene';
import { useNear } from '../../hooks/useNear';
import { PHOTOS, masked, plate } from './scenery';

/** The same trick as the opening, at the end of the day: the last words set behind the range. */
export default function DuskScene() {
  const { isAuthenticated, isLoading } = useAuth();
  const root = useRef(null);
  const sky = useRef(null);
  const words = useRef(null);
  const range = useRef(null);
  const cloud = useRef(null);
  const near = useNear(root);
  const width = window.innerWidth < 640 ? 1600 : 2000;

  useScene(root, ({ view, x, y, vh }) => {
    const t = Math.min(1, view / 0.62);
    const left = 1 - t;
    sky.current.style.transform = `translate3d(${x * -8}px, 0, 0) scale(1.08)`;
    words.current.style.transform = `translate3d(${x * -14}px, ${left * vh * 0.14 + y * -5}px, 0)`;
    range.current.style.transform = `translate3d(${x * 16}px, ${left * vh * 0.1 + y * 6}px, 0) scale(${1.05 + t * 0.05})`;
    cloud.current.style.transform = `translate3d(${x * 34 - t * 60}px, ${left * 80}px, 0)`;
  });

  return (
    <section id="about" ref={root} className="relative scroll-mt-[-1rem] h-[88svh] min-h-[620px] overflow-hidden bg-ink text-white">
      <div className="dusk-plate" aria-hidden="true">
        <div ref={sky} className="plate absolute inset-0 will-change-transform" style={near ? { backgroundImage: `url("${plate(PHOTOS.dusk, width)}")` } : undefined} />
      </div>
      <div aria-hidden="true" className="absolute inset-0 bg-[#1F5C99] mix-blend-soft-light" />
      <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,#123B63_0%,rgba(18,59,99,0)_22%)]" />

      <h2
        ref={words}
        className="absolute inset-x-0 top-[10.5%] px-4 text-center text-[clamp(3.2rem,9.6vw,9.5rem)] font-bold leading-[0.9] tracking-[-0.05em] will-change-transform sm:top-[15.5%]"
      >
        Leave the group chat
      </h2>

      <div className="dusk-plate" aria-hidden="true">
        <div ref={range} className="plate absolute inset-0 origin-[50%_80%] will-change-transform" style={near ? masked(PHOTOS.dusk, 'dusk-range', width) : undefined} />
      </div>
      <div ref={cloud} aria-hidden="true" className="absolute inset-0 will-change-transform">
        <img src="/scenes/mist-puff.webp" alt="" className="drift absolute left-[4%] top-[62%] w-[60vw] min-w-[480px] opacity-20" />
      </div>
      <Snow depth={[0.1, 0.9]} density={0.6} />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/2 bg-[linear-gradient(180deg,transparent,#172B45_88%)]" />

      <div className="frame absolute inset-x-0 bottom-14 flex flex-col items-center gap-7 text-center sm:bottom-20">
        <p className="max-w-[46ch] text-lg leading-relaxed sm:text-xl">
          One person should not have to do all the research. Put the money, the votes and the plan
          where everyone can see them, from day one.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button to="/trips/new" size="lg" variant="inverse">Create a trip</Button>
          {!isLoading && (
            <Button to={isAuthenticated ? '/dashboard' : '/signup'} size="lg" variant="inverseOutline">
              {isAuthenticated ? 'Go to dashboard' : 'Sign up free'}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
