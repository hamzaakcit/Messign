/** Said where a button is missing because of the role, so the screen does not just look broken. */
export function MarketingReadOnlyNote({ className = '' }: { className?: string }): JSX.Element {
  return (
    <p data-testid="marketing-read-only" className={`rounded-lg border border-[#e7e0d6] bg-white px-3 py-2 text-xs text-[#57534e] ${className}`}>
      Only a manager or admin can make changes in Marketing. You can look, but not change.
    </p>
  );
}
