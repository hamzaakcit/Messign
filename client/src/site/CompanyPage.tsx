import { Link } from 'react-router-dom';
import { PageHeader, SiteContainer, useSiteMeta } from './ui';

/** About page. It describes what Messign builds and who sends. It names no entity, role, or founder background. */
export function CompanyPage(): JSX.Element {
  useSiteMeta(
    'About Messign',
    'Messign builds Engage, a customer engagement workspace. The business that uses it is the sender of its own messages.',
  );

  return (
    <SiteContainer>
      <PageHeader
        kicker="About"
        title="Software for customer messages that a team approves."
        lede="Messign builds Engage, a workspace where a business keeps its customer profiles and consent, and runs journeys that wait for approval. The business that uses Messign is the sender of its own messages."
      />
      <div className="max-w-[42rem] space-y-6 pb-20 text-[16px] leading-7 text-[#3d4d63]">
        <p>
          Engage is built for teams that already have customers and want to write to them with a record of consent, an approval
          step before any journey runs, and the reasons for any marketing message that is blocked or made to wait.
        </p>
        <p>
          The business keeps its sending accounts and their credentials. Messign provides the software. Sending for a business
          starts off and can be switched off at any time.
        </p>
        <p className="flex flex-wrap gap-6 pt-2 text-[15px]">
          <Link to="/engage" className="font-medium text-[#1a56db] hover:underline">
            Explore Engage
          </Link>
          <Link to="/login" className="font-medium text-[#1a56db] hover:underline">
            Login
          </Link>
        </p>
      </div>
    </SiteContainer>
  );
}
