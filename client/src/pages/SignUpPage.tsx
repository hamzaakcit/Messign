import { Link } from 'react-router-dom';
import { UserPlus, ArrowLeft } from 'lucide-react';
import { useSiteMeta } from '@/site/ui';

/**
 * The /signup address. It is not a public sign-up form. Accounts are provisioned by the Messign team, so the page says
 * so and links to the places a visitor can go next.
 */
export function SignUpPage() {
  useSiteMeta('Messign accounts', 'Messign accounts are provisioned by the Messign team.');

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-lg border border-gray-200 p-8 text-center">
        <div className="flex justify-center mb-6">
          <div className="w-14 h-14 rounded-full bg-blue-100 flex items-center justify-center">
            <UserPlus className="w-7 h-7 text-blue-600" aria-hidden />
          </div>
        </div>
        <h1 className="text-xl font-semibold text-gray-900 mb-2">Messign accounts</h1>
        <p className="text-gray-700 text-sm mb-6">
          Messign accounts are provisioned by the Messign team. Existing customers sign in with the account they already have.
        </p>
        <div className="flex flex-col gap-3 items-center">
          <Link to="/login" className="inline-flex items-center gap-2 rounded-full bg-[#1a56db] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1648b8]">
            Login
          </Link>
          <Link to="/engage" className="text-blue-700 hover:text-blue-800 font-medium text-sm">
            Read how a team works in Engage
          </Link>
          <Link to="/" className="inline-flex items-center gap-2 text-blue-700 hover:text-blue-800 font-medium text-sm">
            <ArrowLeft className="w-4 h-4" aria-hidden />
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
