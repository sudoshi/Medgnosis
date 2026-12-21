// Marks a Panel Command value as a model estimate rather than a count from data.

const MODELED_TITLE =
  'Modeled estimate from protocol effect-size assumptions, not a measured count. Do not report as an outcome.';

export function ModeledChip({ className = '' }: { className?: string }) {
  return (
    <span
      className={`sig-chip caution text-[8.5px] py-[1px] px-[5px] uppercase tracking-[0.05em] ${className}`}
      title={MODELED_TITLE}
      aria-label="Modeled estimate"
    >
      Modeled
    </span>
  );
}
