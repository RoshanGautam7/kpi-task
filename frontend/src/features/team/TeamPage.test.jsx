import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '@/api/auth';
import { ApiError } from '@/api/client';
import { Providers, createQueryClient } from '@/app/Providers';
import { AddMemberCard } from './AddMemberCard';
import { MembersCard } from './MembersCard';

vi.mock('@/contexts/AuthContext', () => ({
  AuthProvider: ({ children }) => children,
  useAuth: () => ({ user: { id: 'me' } }),
}));
vi.mock('@/api/auth');

const person = (id, fullName, extra) => ({
  id,
  fullName,
  username: id,
  email: `${id}@team.test`,
  status: 'ACTIVE',
  locked: false,
  ...extra,
});
const members = [
  person('me', 'Founder'),
  person('mate', 'Team Mate', { locked: true }),
  person('gone', 'Old Hand', { status: 'DEACTIVATED' }),
];

const show = (card) =>
  render(<Providers queryClient={createQueryClient({ retry: false })}>{card}</Providers>);

describe('MembersCard', () => {
  beforeEach(() => {
    api.listMembers.mockResolvedValue({ items: members });
    api.unlockMember.mockResolvedValue({});
    api.removeMember.mockResolvedValue({});
    api.setMemberPassword.mockResolvedValue({});
  });

  it('lists active members and offers actions for others only', async () => {
    show(<MembersCard />);
    expect(await screen.findByText('Team Mate')).toBeTruthy();
    expect(screen.queryByText('Old Hand')).toBeNull();
    expect(screen.getAllByRole('button', { name: /^Remove / })).toHaveLength(1);
    expect(screen.getByText('Locked')).toBeTruthy();
  });

  it('unlocks a locked member', async () => {
    const actor = userEvent.setup();
    show(<MembersCard />);
    await actor.click(await screen.findByRole('button', { name: 'Unlock Team Mate' }));
    await waitFor(() => expect(api.unlockMember).toHaveBeenCalledWith('mate'));
  });

  it('sets a new password for a teammate', async () => {
    const actor = userEvent.setup();
    show(<MembersCard />);
    await actor.click(await screen.findByRole('button', { name: 'Set password for Team Mate' }));

    const dialog = screen.getByRole('dialog');
    await actor.type(within(dialog).getByLabelText('New password'), 'fresh-pass-22');
    await actor.click(within(dialog).getByRole('button', { name: 'Set password' }));
    await waitFor(() =>
      expect(api.setMemberPassword).toHaveBeenCalledWith('mate', { password: 'fresh-pass-22' }),
    );
  });

  it('removes a member only after confirmation', async () => {
    const actor = userEvent.setup();
    show(<MembersCard />);

    await actor.click(await screen.findByRole('button', { name: 'Remove Team Mate' }));
    expect(api.removeMember).not.toHaveBeenCalled();

    const dialog = screen.getByRole('dialog');
    await actor.click(within(dialog).getByRole('button', { name: 'Remove member' }));
    await waitFor(() => expect(api.removeMember).toHaveBeenCalledWith('mate'));
  });
});

describe('AddMemberCard', () => {
  it('shows a rejected username on its field', async () => {
    api.addMember.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'USERNAME_TAKEN',
        message: 'That username is taken',
        errors: [{ field: 'body.username', message: 'That username is taken' }],
      }),
    );
    const actor = userEvent.setup();
    show(<AddMemberCard />);

    await actor.type(screen.getByLabelText('Full name'), 'New Person');
    await actor.type(screen.getByLabelText('Username'), 'mate');
    await actor.type(screen.getByLabelText('Email'), 'new@team.test');
    await actor.type(screen.getByLabelText('Password'), 'long-enough-pass');
    await actor.click(screen.getByRole('button', { name: 'Add member' }));

    expect(await screen.findByText('That username is taken')).toBeTruthy();
    expect(screen.getByLabelText('Username').getAttribute('aria-invalid')).toBe('true');
  });
});
