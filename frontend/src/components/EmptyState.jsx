import React from 'react';
import { Compass } from 'lucide-react';
import Button from './Button';

export default function EmptyState({
  icon: Icon = Compass,
  title,
  description,
  actionLabel,
  onAction,
  className = '',
}) {
  return (
    <div className={`panel px-5 py-10 sm:px-8 sm:py-12 ${className}`}>
      <Icon className="h-7 w-7 text-action" strokeWidth={1.75} />
      <h3 className="mt-5 text-xl font-bold text-ink">{title}</h3>
      {description && <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">{description}</p>}
      {actionLabel && onAction && (
        <Button onClick={onAction} className="mt-6">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
