import { Link } from 'react-router-dom';
import { PageHeader, SiteContainer, useSiteMeta } from './ui';

/**
 * Access page. It is kept at its address and is not in the primary navigation. It states how access works today:
 * existing customers sign in, and the Messign team provisions accounts. It offers no contact form, address, or request
 * action, because none exists.
 */
export function ContactPage(): JSX.Element {
  useSiteMeta(
    'Access to Messign',
    'Existing customers sign in with their Messign account. Accounts are provisioned by the Messign team.',
  );

  return (
    <SiteContainer>
      <PageHeader
        kicker="Access"
        title="Access to Messign"
        lede="Existing customers sign in with their Messign account. Accounts are provisioned by the Messign team."
      />
      <div className="grid gap-4 pb-20 md:grid-cols-2">
        <article className="rounded-[28px] border border-[#d5deea] bg-white p-7">
          <h2 className="text-[1.4rem] font-medium tracking-[-0.03em]">Already have an account</h2>
          <p className="mt-3 text-[15px] leading-7 text-[#3d4d63]">Sign in to the Messign workspace.</p>
          <Link to="/login" className="mt-5 inline-flex text-[15px] font-medium text-[#1a56db] hover:underline">
            Login
          </Link>
        </article>
        <article className="rounded-[28px] border border-[#d5deea] bg-white p-7">
          <h2 className="text-[1.4rem] font-medium tracking-[-0.03em]">Want to see the product first</h2>
          <p className="mt-3 text-[15px] leading-7 text-[#3d4d63]">
            Read how a team works in Engage, from customer profile to approved message.
          </p>
          <Link to="/engage" className="mt-5 inline-flex text-[15px] font-medium text-[#1a56db] hover:underline">
            Explore Engage
          </Link>
        </article>
      </div>
    </SiteContainer>
  );
}
