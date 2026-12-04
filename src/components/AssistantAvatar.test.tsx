import { render, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import AssistantAvatar from './AssistantAvatar';

afterEach(() => cleanup());

const WEBBEE = '/icons/webbee.png';

describe('AssistantAvatar', () => {
  it('shows the built-in Webbee image when no src is set, regardless of name (no letters)', () => {
    const { container } = render(<AssistantAvatar src="" name="Mail AI" size={24} />);
    const img = container.querySelector('img');
    expect(img).toBeTruthy();
    expect(img?.getAttribute('src')).toBe(WEBBEE);
    // The platform assistant never falls back to a first-letter monogram.
    expect(container.textContent).toBe('');
  });

  it('shows the built-in image for the Webbee name with no src', () => {
    const { container } = render(<AssistantAvatar src={null} name="Webbee" size={40} />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe(WEBBEE);
  });

  it('uses a custom avatar when provided (avatar stays replaceable)', () => {
    const { container } = render(<AssistantAvatar src="data:image/svg+xml,custom" name="Webbee" size={40} />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('data:image/svg+xml,custom');
  });

  it('degrades a broken custom avatar to the built-in Webbee image', () => {
    const { container } = render(<AssistantAvatar src="https://broken.example/x.png" name="Webbee" size={40} />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe('https://broken.example/x.png');
    fireEvent.error(img!);
    expect(container.querySelector('img')?.getAttribute('src')).toBe(WEBBEE);
  });
});
