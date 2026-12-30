import React, { useState } from 'react';
import { Mountain } from 'lucide-react';

export default function SmartImage({ src, alt, className = '', fallbackLabel = '' }) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0866E9]/20 via-[#AFCBF1]/20 to-[#AFCBF1]/25 text-[#0866E9] ${className}`}
        role="img"
        aria-label={alt}
      >
        <Mountain className="h-7 w-7 opacity-60" />
        {fallbackLabel && (
          <span className="mt-1 text-xs font-medium text-[#102A50]/70 px-2 text-center">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
