import { LogOut, UserRound } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { Avatar } from '@/components/ui/Avatar';
import { Dropdown, DropdownItem } from '@/components/ui/Dropdown';
import { useAuth } from '@/contexts/AuthContext';

export function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;

  const signOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <Dropdown
      align="end"
      label={user.email}
      trigger={
        <button
          type="button"
          aria-label="Account menu"
          className="focus-visible:ring-accent rounded-full outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
        >
          <Avatar name={user.fullName} src={user.avatarUrl} />
        </button>
      }
    >
      <DropdownItem asChild>
        <Link to="/account">
          <UserRound className="size-4" aria-hidden="true" />
          Account
        </Link>
      </DropdownItem>
      <DropdownItem onSelect={signOut}>
        <LogOut className="size-4" aria-hidden="true" />
        Sign out
      </DropdownItem>
    </Dropdown>
  );
}
