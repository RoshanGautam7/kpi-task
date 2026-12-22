import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '@/api/auth';
import { Providers, createQueryClient } from '@/app/Providers';
import { MembersCard } from './MembersCard';

vi.mock('@/contexts/AuthContext', () => ({
  AuthProvider: ({ children }) => children,
  useAuth: () => ({ user: { id: 'me' } }),
}));
vi.mock('@/api/auth');

const members = [
  { id: 'me', fullName: 'Founder', email: 'founder@team.test', status: 'ACTIVE' },
  { id: 'mate', fullName: 'Team Mate', email: 'mate@team.test', status: 'ACTIVE' },
  { id: 'gone', fullName: 'Old Hand', email: 'old@team.test', status: 'DEACTIVATED' },
];

const show = () =>
  render(
    <Providers queryClient={createQueryClient({ retry: false })}>
      <MembersCard />
    </Providers>,
  );

describe('MembersCard', () => {
  beforeEach(() => {
    api.listMembers.mockResolvedValue({ items: members });
    api.removeMember.mockResolvedValue({});
  });

  it('lists active members and offers removal for others only', async () => {
    show();
    expect(await screen.findByText('Team Mate')).toBeTruthy();
    expect(screen.queryByText('Old Hand')).toBeNull();
    expect(screen.getAllByRole('button', { name: /^Remove / })).toHaveLength(1);
  });

  it('removes a member only after confirmation', async () => {
    const actor = userEvent.setup();
    show();

    await actor.click(await screen.findByRole('button', { name: 'Remove Team Mate' }));
    expect(api.removeMember).not.toHaveBeenCalled();

    const dialog = screen.getByRole('dialog');
    await actor.click(within(dialog).getByRole('button', { name: 'Remove member' }));
    await waitFor(() => expect(api.removeMember).toHaveBeenCalledWith('mate'));
  });
});
