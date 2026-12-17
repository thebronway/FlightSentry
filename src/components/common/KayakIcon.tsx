interface KayakIconProps {
  className?: string;
}

export default function KayakIcon({ className = 'w-4 h-4' }: KayakIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M5 3.5h3.6v7.1l6.8-7.1h4.5l-7.2 7.5L20.5 20.5h-4.6l-5.7-7.1-1.6 1.7v5.4H5V3.5z" />
    </svg>
  );
}