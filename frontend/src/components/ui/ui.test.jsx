import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { initials } from './Avatar';
import { Button } from './Button';
import { ErrorState } from './ErrorState';
import { Input } from './Input';
import { Modal } from './Modal';
import { ThemeToggle } from './ThemeToggle';

describe('Button', () => {
  it('cannot be clicked while loading', async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Save' });
    await userEvent.click(button);

    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(onClick).not.toHaveBeenCalled();
  });

  it('does not submit forms by default', () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
  });
});

describe('Input', () => {
  it('links its label and error message', () => {
    render(<Input label="Email" hint="Work email" error="Enter an email" />);
    const input = screen.getByLabelText('Email');

    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription('Enter an email');
  });
});

describe('Modal', () => {
  it('opens, is labelled, and closes with Escape', async () => {
    const user = userEvent.setup();
    render(<Modal title="Confirm" trigger={<Button>Open</Button>} />);

    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('dialog', { name: 'Confirm' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
  });
});

describe('ErrorState', () => {
  it('announces the error and retries', async () => {
    const onRetry = vi.fn();
    render(<ErrorState description="Failed" onRetry={onRetry} />);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Failed');
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe('ThemeToggle', () => {
  it('changes the theme from the keyboard', async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);

    await user.tab();
    await user.keyboard('{Enter}');
    await user.click(await screen.findByRole('menuitemradio', { name: 'Dark' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('button', { name: 'Theme: Dark' })).toBeInTheDocument();
  });
});

describe('initials', () => {
  it.each([
    ['Ada Lovelace', 'AL'],
    ['  mary  jane  watson ', 'MW'],
    ['Plato', 'P'],
    ['', ''],
  ])('reads "%s" as %s', (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});
