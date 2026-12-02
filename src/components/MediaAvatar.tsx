import React, { useState } from 'react';
import { Shield, User } from 'lucide-react';

interface MediaAvatarProps {
  src?: string;
  alt: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'player' | 'team';
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-24 h-24 text-2xl',
};

export const MediaAvatar: React.FC<MediaAvatarProps> = ({
  src,
  alt,
  size = 'md',
  variant = 'player',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        aria-label={alt}
        className={`${SIZE_MAP[size]} ${
          variant === 'team' ? 'rounded-xl' : 'rounded-full'
        } bg-[#161C2E] border border-white/10 flex items-center justify-center text-slate-300 font-display font-bold shrink-0 ${className}`}
      >
        {variant === 'team' ? (
          <Shield className="w-1/2 h-1/2 text-sky-400" />
        ) : (
          <User className="w-1/2 h-1/2 text-violet-400" />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${SIZE_MAP[size]} ${
        variant === 'team' ? 'rounded-xl' : 'rounded-full'
      } object-cover bg-[#161C2E] border border-white/10 shrink-0 ${className}`}
    />
  );
};

interface SafeCoverProps {
  src?: string;
  alt: string;
  className?: string;
}

export const SafeCover: React.FC<SafeCoverProps> = ({ src, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        aria-label={alt}
        className={`bg-[#0B0F1A] border-b border-white/10 flex items-center justify-center ${className}`}
      >
        <span className="font-display text-xs tracking-widest text-slate-500 uppercase">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover bg-[#0B0F1A] ${className}`}
    />
  );
};
