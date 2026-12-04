import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import ChatWelcome from './ChatWelcome';

// AssistantAvatar is covered by its own test; stub it to echo the name.
vi.mock('@/components/AssistantAvatar', () => ({
  default: ({ name }: { name: string }) => <span data-testid="avatar">{name}</span>,
}));

afterEach(() => cleanup());

describe('ChatWelcome', () => {
  it('introduces Imperal Cloud as the ICNLI AI Cloud OS with the dynamic assistant name', () => {
    render(<ChatWelcome name="Webbee" avatar="" onSuggestion={() => {}} />);
    expect(screen.getByText(/Imperal Cloud/)).toBeTruthy();
    expect(screen.getByText(/ICNLI AI Cloud OS/)).toBeTruthy();
    expect(screen.getAllByText(/Webbee/).length).toBeGreaterThan(0);
  });

  it('honors a renamed assistant identity', () => {
    render(<ChatWelcome name="Aria" avatar="" onSuggestion={() => {}} />);
    expect(screen.getAllByText(/Aria/).length).toBeGreaterThan(0);
  });

  it('shows the three onboarding points incl. the Marketplace card', () => {
    render(<ChatWelcome name="Webbee" avatar="" onSuggestion={() => {}} />);
    expect(screen.getByText('Add apps')).toBeTruthy();
  });

  it('links to the Marketplace', () => {
    const { container } = render(<ChatWelcome name="Webbee" avatar="" onSuggestion={() => {}} />);
    expect(container.querySelector('a[href="/marketplace"]')).toBeTruthy();
  });

  it('sends a suggestion when an example chip is clicked', () => {
    const onSuggestion = vi.fn();
    render(<ChatWelcome name="Webbee" avatar="" onSuggestion={onSuggestion} />);
    fireEvent.click(screen.getByText('What can you do?'));
    expect(onSuggestion).toHaveBeenCalledWith('What can you do?');
  });
});
