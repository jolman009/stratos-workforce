/** The Schedule Me Now mark. Decorative: nearby text carries the name. */
export function BrandMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  return <img src="/brand/mark.png" alt="" width={size} height={size} className={`block shrink-0 object-contain ${className}`} />;
}

/** "Schedule Me Now", with "Now" in the brand accent colour. */
export function BrandName({ className = '' }: { className?: string }) {
  return (
    <span className={className}>
      Schedule Me <span className="text-brand-accent">Now</span>
    </span>
  );
}
