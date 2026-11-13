import React from 'react';

interface OrderakLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'full' | 'icon' | 'white';
}

export const OrderakLogo: React.FC<OrderakLogoProps> = ({
  className = '',
  size = 'md',
  variant = 'full',
}) => {
  // Size measurements
  const dimensions = {
    sm: { height: 32, iconSize: 28, textClass: 'text-lg', subClass: 'text-[13px]' },
    md: { height: 42, iconSize: 36, textClass: 'text-2xl', subClass: 'text-[13px]' },
    lg: { height: 54, iconSize: 46, textClass: 'text-3xl', subClass: 'text-xs' },
    xl: { height: 72, iconSize: 60, textClass: 'text-4xl', subClass: 'text-sm' },
  }[size];

  const isWhite = variant === 'white';
  const primaryColor = isWhite ? '#ffffff' : '#0c4a34';

  // Standalone Icon matching the logo's parcel box in motion circle
  const LogoIcon = (
    <div
      className="relative shrink-0 flex items-center justify-center rounded-full transition-transform"
      style={{
        width: dimensions.iconSize,
        height: dimensions.iconSize,
      }}
    >
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full drop-"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Speed motion lines on right (RTL left) */}
        <line x1="8" y1="36" x2="26" y2="36" stroke={primaryColor} strokeWidth="6" strokeLinecap="round" />
        <line x1="2" y1="50" x2="30" y2="50" stroke={primaryColor} strokeWidth="6.5" strokeLinecap="round" />
        <line x1="8" y1="64" x2="26" y2="64" stroke={primaryColor} strokeWidth="6" strokeLinecap="round" />

        {/* Circular main container */}
        <circle cx="58" cy="50" r="38" fill={primaryColor} />

        {/* Isometric Delivery Box / Parcel in center */}
        {/* Top Face */}
        <polygon points="58,26 76,35 58,44 40,35" fill="#f0fdf4" stroke={primaryColor} strokeWidth="1.5" />
        {/* Top Tape Line */}
        <line x1="49" y1="30.5" x2="67" y2="39.5" stroke={primaryColor} strokeWidth="2.5" strokeLinecap="round" />

        {/* Left Face */}
        <polygon points="40,35 58,44 58,66 40,57" fill="#dcfce7" stroke={primaryColor} strokeWidth="1.5" />
        {/* Left Tape Extension */}
        <line x1="49" y1="39.5" x2="49" y2="61.5" stroke={primaryColor} strokeWidth="2.5" strokeLinecap="round" />

        {/* Right Face */}
        <polygon points="58,44 76,35 76,57 58,66" fill="#bbf7d0" stroke={primaryColor} strokeWidth="1.5" />
      </svg>
    </div>
  );

  if (variant === 'icon') {
    return <div className={`inline-flex items-center ${className}`}>{LogoIcon}</div>;
  }

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {/* Speed Parcel Icon */}
      {LogoIcon}

      {/* Brand Typography */}
      <div className="flex flex-col text-start leading-none">
        <div className="flex items-baseline gap-1.5">
          <span
            className={`font-bold tracking-tight ${dimensions.textClass}`}
            style={{
              color: primaryColor,
              fontFamily: "'Cairo', 'Tajawal', sans-serif",
            }}
          >
            أوردرك
          </span>
          <span
            className="text-[13px] font-bold px-1.5 py-0.2 rounded-md"
            style={{
              backgroundColor: isWhite ? 'rgba(255,255,255,0.2)' : '#e0f3e8',
              color: isWhite ? '#ffffff' : '#0c4a34',
            }}
          >
            فاقوس
          </span>
        </div>

        {/* Subtitle: — Your order — */}
        <span
          className={`font-medium tracking-widest uppercase mt-0.5 ${dimensions.subClass}`}
          style={{
            color: isWhite ? '#d1fae5' : '#065f46',
            letterSpacing: '0.15em',
          }}
        >
          — Your order —
        </span>
      </div>
    </div>
  );
};
