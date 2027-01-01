import React from 'react';
import { getInitials } from '../utils/formatters';

export default function MemberAvatar({ name, color = '#3072B5', size = 'md', className = '' }) {
  const sizes = {
    xs: 'h-7 w-7 text-[11px]',
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-12 w-12 text-base',
  };

  return (
    <span
      title={name}
      style={{ backgroundColor: color }}
      className={`inline-flex items-center justify-center rounded-full font-bold text-white ring-2 ring-white shrink-0 select-none ${
        sizes[size] || sizes.md
      } ${className}`}
    >
      {getInitials(name)}
    </span>
  );
}

export function MemberAvatarGroup({ members = [], max = 4, size = 'sm' }) {
  const visible = members.slice(0, max);
  const extra = members.length - visible.length;

  return (
    <span className="flex items-center -space-x-0.5">
      {visible.map((member) => (
        <MemberAvatar
          key={member.id || member.email}
          name={member.name || member.email}
          color={member.avatarColor}
          size={size}
        />
      ))}
      {extra > 0 && (
        <span
          className={`inline-flex items-center justify-center rounded-full bg-slate-100 text-ink font-semibold ring-2 ring-white ${
            size === 'xs' ? 'h-7 w-7 text-[11px]' : 'h-8 w-8 text-xs'
          }`}
        >
          +{extra}
        </span>
      )}
    </span>
  );
}
