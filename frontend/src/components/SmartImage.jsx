import React, { useLayoutEffect, useRef, useState } from 'react';

/**
 * Photo with a drawn fallback, so a missing image still looks intended. Until it has loaded its
 * place breathes softly, then it fades in; one the browser already has is simply there.
 */
export default function SmartImage({ src, alt, className = '', fallbackLabel = '', eager = false, srcSet, sizes }) {
  const [failed, setFailed] = useState(false);

  const [state, setState] = useState('waiting');
  const image = useRef(null);

  useLayoutEffect(() => {
    setFailed(false);
    setState(image.current?.complete && image.current.naturalWidth ? 'there' : 'waiting');
  }, [src]);

  if (failed || !src) {
    return (
      <div className={`relative overflow-hidden bg-pale ${className}`} role="img" aria-label={alt}>
        <svg
          viewBox="0 0 400 260"
          preserveAspectRatio="xMidYMax slice"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <circle cx="306" cy="74" r="26" fill="#fff" />
          <path d="M0 190 96 92l64 62 58-74 182 180H0Z" fill="#78B8ED" />
          <path d="M0 236 74 172l70 48 92-86 164 126H0Z" fill="#397FC5" />
        </svg>
        {fallbackLabel && (
          <span className="absolute left-3 top-3 max-w-[70%] text-xs font-semibold text-navy">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      ref={image}
      sizes={sizes}
      srcSet={srcSet}
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onLoad={() => setState((now) => (now === 'waiting' ? 'arrived' : now))}
      onError={() => setFailed(true)}
      className={`${className} ${{ waiting: 'photo-wait', arrived: 'photo-arrive' }[state] || ''}`}
    />
  );
}
