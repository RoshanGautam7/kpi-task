import { useQueryClient } from '@tanstack/react-query';
import { CircleUserRound } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { session } from '@/api/session';
import { Button } from '@/components/ui/Button';
import { Dropdown, DropdownItem } from '@/components/ui/Dropdown';
import { useToast } from '@/components/ui/Toast';
import { useSession } from '../useSession';

export function UserMenu() {
  const { status, user } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const notify = useToast();

  if (status === 'signedOut') {
    return (
      <Link
        to="/login"
        className="text-accent hover:bg-sunken flex h-11 items-center rounded-lg px-3 font-medium sm:h-9"
      >
        Sign in
      </Link>
    );
  }
  if (status !== 'signedIn') return null;

  async function signOut() {
    try {
      await session.logout();
      queryClient.removeQueries({ queryKey: ['account'] });
      navigate('/login');
    } catch (error) {
      notify({ tone: 'danger', title: 'Could not sign out', description: error.message });
    }
  }

  return (
    <Dropdown
      label={user.email}
      trigger={
        <Button variant="ghost" size="icon" aria-label="Account menu">
          <CircleUserRound className="size-5" aria-hidden="true" />
        </Button>
      }
    >
      <DropdownItem onSelect={() => navigate('/account/security')}>Security</DropdownItem>
      <DropdownItem onSelect={signOut}>Sign out</DropdownItem>
    </Dropdown>
  );
}
