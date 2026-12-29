import { reasonText } from '../copyDraftText';
import { ErrorLine } from '../ui';

/** Why the server refused what the AI wrote, in words. */
export function aiProblemText(code: string): string {
  switch (code) {
    case 'number_not_in_brief': return 'The AI wrote a number that is not in your description. Write discounts, prices and dates in digits, then try again.';
    case 'coupon_not_in_brief': return 'The AI made up a discount code. Put the code in your description, or say that there is none.';
    case 'coupon_missing': return 'The pop-up is for giving a discount code, but there is none in it. Put the code in your description and try again.';
    case 'link_not_allowed': return 'The AI wrote a web address in the text. Put the address in the link field instead, then try again.';
    case 'markup_not_allowed': return 'The AI wrote code instead of plain text. Try again.';
    case 'more_than_the_piece': return 'The change would have moved other parts of the pop-up too, so nothing was changed. Try again, or change the whole version.';
    default: return reasonText(code);
  }
}

export function AiProblem({ error }: { error: unknown }): JSX.Element {
  const reasons = (error as { body?: { reasons?: unknown } } | null)?.body?.reasons;
  return (
    <>
      <ErrorLine error={error} />
      {Array.isArray(reasons) && (
        <ul className="list-disc space-y-1 pl-5 text-sm text-app-text" data-testid="popup-ai-reasons">
          {reasons.map((code) => <li key={String(code)}>{aiProblemText(String(code))}</li>)}
        </ul>
      )}
    </>
  );
}
