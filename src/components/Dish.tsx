// Dish illustration drawn inline (no stock photos). `hue` picks the food colour.
export function Dish({ hue, className = "" }: { hue: number; className?: string }) {
  return (
    <svg viewBox="0 0 200 200" role="img" aria-hidden="true" className={className} width="200" height="200">
      <rect width="200" height="200" fill={`hsl(${hue} 55% 93%)`} />
      <ellipse cx="100" cy="112" rx="78" ry="26" fill="#d9d2c7" />
      <circle cx="100" cy="98" r="70" fill="#ffffff" stroke="#d9d2c7" strokeWidth="4" />
      <circle cx="100" cy="98" r="48" fill={`hsl(${hue} 70% 58%)`} />
      <circle cx="82" cy="86" r="10" fill={`hsl(${hue} 75% 70%)`} />
      <circle cx="116" cy="108" r="12" fill={`hsl(${hue} 65% 45%)`} />
      <circle cx="104" cy="82" r="6" fill="#7fb069" />
      <circle cx="90" cy="116" r="6" fill="#7fb069" />
    </svg>
  );
}
