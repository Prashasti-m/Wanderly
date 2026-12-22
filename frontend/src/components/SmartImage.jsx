import React, { useState } from 'react';
import { Mountain } from 'lucide-react';

export default function SmartImage({ src, alt, className = '', fallbackLabel = '' }) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#397FC5]/20 via-[#78B8ED]/20 to-[#78B8ED]/25 text-[#397FC5] ${className}`}
        role="img"
        aria-label={alt}
      >
        <Mountain className="h-7 w-7 opacity-60" />
        {fallbackLabel && (
          <span className="mt-1 text-xs font-medium text-[#172B45]/70 px-2 text-center">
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
