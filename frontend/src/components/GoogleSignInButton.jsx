import React, { useEffect, useRef, useState } from 'react';

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

function loadGoogleIdentityScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Sign-In is only available in the browser.'));
  }
  if (window.google?.accounts?.id) {
    return Promise.resolve(window.google);
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      const checkReady = () => {
        if (window.google?.accounts?.id) {
          resolve(window.google);
        } else {
          reject(new Error('Google Identity Services failed to initialize.'));
        }
      };
      existing.addEventListener('load', checkReady, { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Unable to load Google Identity Services.')),
        { once: true }
      );
      setTimeout(() => {
        if (window.google?.accounts?.id) {
          resolve(window.google);
        }
      }, 300);
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.id) {
        resolve(window.google);
      } else {
        reject(new Error('Google Identity Services failed to initialize.'));
      }
    };
    script.onerror = () => reject(new Error('Unable to load Google Identity Services.'));
    document.head.appendChild(script);
  });
}

export default function GoogleSignInButton({
  label = 'Continue with Google',
  disabled = false,
  onCredential,
  onError,
}) {
  const wrapperRef = useRef(null);
  const googleContainerRef = useRef(null);
  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);
  const [gisReady, setGisReady] = useState(false);
  const [gisUnavailableReason, setGisUnavailableReason] = useState('');

  const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();

  useEffect(() => {
    onCredentialRef.current = onCredential;
    onErrorRef.current = onError;
  }, [onCredential, onError]);

  useEffect(() => {
    if (!googleClientId) {
      setGisReady(false);
      setGisUnavailableReason(
        'Google Sign-In is not configured yet. Please set VITE_GOOGLE_CLIENT_ID in frontend/.env.'
      );
      return undefined;
    }

    let cancelled = false;

    loadGoogleIdentityScript()
      .then((google) => {
        if (cancelled || !googleContainerRef.current) return;

        google.accounts.id.initialize({
          client_id: googleClientId,
          callback: (response) => {
            if (response?.credential) {
              onCredentialRef.current?.(response.credential);
            } else {
              onErrorRef.current?.('Google Sign-In was cancelled or did not return a token.');
            }
          },
          ux_mode: 'popup',
        });

        const width = Math.min(
          Math.max(wrapperRef.current?.offsetWidth || 360, 240),
          400
        );

        googleContainerRef.current.innerHTML = '';
        google.accounts.id.renderButton(googleContainerRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          width,
          text: label.toLowerCase().includes('sign up') ? 'signup_with' : 'continue_with',
          shape: 'pill',
          logo_alignment: 'center',
        });

        setGisUnavailableReason('');
        setGisReady(true);
      })
      .catch((error) => {
        if (!cancelled) {
          setGisReady(false);
          setGisUnavailableReason(
            error.message || 'Unable to load Google Identity Services.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [googleClientId, label]);

  const handleFallbackClick = () => {
    if (disabled) return;
    onError?.(
      gisUnavailableReason ||
        'Google Sign-In is not configured yet. Please set VITE_GOOGLE_CLIENT_ID in frontend/.env.'
    );
  };

  return (
    <div ref={wrapperRef} className="w-full min-h-[44px]">
      {googleClientId && !gisUnavailableReason && (
        <div
          ref={googleContainerRef}
          aria-disabled={disabled}
          className={`flex w-full items-center justify-center transition-opacity ${
            gisReady ? 'opacity-100' : 'hidden'
          } ${disabled ? 'pointer-events-none opacity-50' : ''}`}
        />
      )}

      {(!googleClientId || Boolean(gisUnavailableReason) || !gisReady) && (
        <button
          type="button"
          onClick={handleFallbackClick}
          disabled={disabled || (Boolean(googleClientId) && !gisUnavailableReason && !gisReady)}
          className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-white/80 bg-white/80 px-4 text-sm font-bold text-[#174E9C] shadow-[0_2px_8px_rgba(45,82,128,0.05)] transition-all hover:border-white hover:bg-white disabled:opacity-50"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          {label}
        </button>
      )}
    </div>
  );
}
