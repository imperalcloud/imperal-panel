/**
 * Modal — the overlay window formerly (mis)named ui.Dialog.
 *
 * These pin the three things that were actually broken in ui-kit's DDialog and
 * the one thing that must never regress: the legacy `ui.Dialog` wire type has
 * to keep rendering, because shipped extensions still emit it.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { ImperalUIProvider } from '@imperal/ui-kit';
import DModal from './Modal';

function renderModal(props: Record<string, unknown>) {
  cleanup();
  return render(
    <ImperalUIProvider>
      <DModal node={{ type: 'Modal', props }} />
    </ImperalUIProvider>,
  );
}

function panel() {
  return document.querySelector('[role="dialog"]') as HTMLElement | null;
}

describe('Modal', () => {
  it('renders title and body content', () => {
    renderModal({ title: 'App Settings', content: { type: 'Text', props: { content: 'hello' } } });
    expect(screen.getByText('App Settings')).toBeTruthy();
    expect(screen.getByText('hello')).toBeTruthy();
  });

  // Bug #9: the kit hard-codes max-w-[min(100vw,32rem)] with no way to change it.
  it('defaults to the historical 32rem width', () => {
    renderModal({ title: 'Default' });
    expect(panel()?.style.maxWidth).toBe('32rem');
  });

  it('honours named sizes', () => {
    renderModal({ title: 'Wide', size: 'xl' });
    expect(panel()?.style.maxWidth).toBe('56rem');
  });

  it('honours an explicit max_width in any CSS unit', () => {
    renderModal({ title: 'Custom', max_width: '600px' });
    expect(panel()?.style.maxWidth).toBe('600px');
  });

  it('lets max_width win over size', () => {
    renderModal({ title: 'Both', size: 'sm', max_width: '70%' });
    expect(panel()?.style.maxWidth).toBe('70%');
  });

  it('passes through an unknown but CSS-looking size instead of resetting it', () => {
    renderModal({ title: 'Odd', size: '38rem' });
    expect(panel()?.style.maxWidth).toBe('38rem');
  });

  // The empty-blue-button bug: youtube-studio-hub passes confirm_label="" to
  // mean "no confirm button". A JS default only fires on undefined, so the kit
  // rendered a primary button with no label.
  it('drops a button whose label is an empty string', () => {
    const { container } = renderModal({
      title: 'Close only', confirm_label: '', cancel_label: 'Close',
    });
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
    // Scope to the footer: the header's X also carries the accessible name
    // "Close", so an unscoped query is legitimately ambiguous.
    const footer = container.querySelector('.border-t') as HTMLElement;
    const buttons = footer.querySelectorAll('button');
    expect(buttons.length).toBe(1);
    expect(buttons[0].textContent).toBe('Close');
  });

  it('drops the header when there is nothing to put in it', () => {
    // No title, no subtitle, not dismissible -> an empty bordered strip would
    // be pure visual noise.
    const { container } = renderModal({ dismissible: false, confirm_label: '', cancel_label: '' });
    expect(container.querySelectorAll('.border-b').length).toBe(0);
  });

  it('keeps the header when only the close button is there', () => {
    const { container } = renderModal({ confirm_label: '', cancel_label: '' });
    expect(container.querySelectorAll('.border-b').length).toBe(1);
  });

  // `destructive` (SDK 5.9.16) — a one-way door: delete, purge, revoke. A
  // stray backdrop click must never look like a decision on "permanently
  // delete 15,769 rows", so the strict variant cannot be dismissed except by
  // an explicit button, and its confirm button carries the danger tint.
  it('tints the confirm button with danger when destructive', () => {
    const { container } = renderModal({ title: 'Purge', destructive: true, confirm_label: 'Delete' });
    const footer = container.querySelector('.border-t') as HTMLElement;
    const confirm = Array.from(footer.querySelectorAll('button')).find(
      (b) => b.textContent === 'Delete',
    )!;
    expect(confirm.className).toContain('bg-danger');
    expect(confirm.className).not.toContain('bg-primary');
  });

  it('cannot be dismissed by the backdrop when destructive', () => {
    const { container } = renderModal({ title: 'Purge', destructive: true });
    const backdrop = container.firstChild as HTMLElement;
    fireEvent.pointerDown(backdrop);
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
  });

  it('cannot be dismissed by Escape when destructive', () => {
    renderModal({ title: 'Purge', destructive: true });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
  });

  it('hides the header close button when destructive', () => {
    renderModal({ title: 'Purge', destructive: true });
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });

  it('drops the whole footer when both labels are blank', () => {
    const { container } = renderModal({ title: 'Bare', confirm_label: '', cancel_label: '' });
    // Only the header separator remains; no footer bar.
    expect(container.querySelectorAll('.border-t').length).toBe(0);
  });

  it('still shows localized defaults when labels are omitted', () => {
    renderModal({ title: 'Defaults' });
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
  });

  it('fires on_confirm through onAction', async () => {
    const onAction = vi.fn();
    cleanup();
    render(
      <ImperalUIProvider>
        <DModal
          node={{
            type: 'Modal',
            props: { title: 'Go', on_confirm: { type: 'call', function: 'save' } },
          }}
          onAction={onAction}
        />
      </ImperalUIProvider>,
    );
    (screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement).click();
    expect(onAction).toHaveBeenCalledWith({ type: 'call', function: 'save' });
  });

  it('hides the close button when not dismissible', () => {
    renderModal({ title: 'Locked', dismissible: false });
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  });

  it('renders nothing when open is false', () => {
    renderModal({ title: 'Hidden', open: false });
    expect(panel()).toBeNull();
  });

  it('keeps the body as the only scrolling region', () => {
    const { container } = renderModal({
      title: 'Long',
      content: { type: 'Text', props: { content: 'x'.repeat(200) } },
    });
    const scrollers = container.querySelectorAll('.overflow-y-auto');
    expect(scrollers.length).toBe(1);
    expect(scrollers[0].className).toContain('overscroll-contain');
  });

  it('renders a subtitle when given', () => {
    renderModal({ title: 'T', subtitle: 'secondary line' });
    expect(screen.getByText('secondary line')).toBeTruthy();
  });

  // The whole point of the alias: shipped extensions still emit type "Dialog".
  it('renders the legacy Dialog wire type identically', () => {
    cleanup();
    render(
      <ImperalUIProvider>
        <DModal node={{ type: 'Dialog', props: { title: 'Legacy', size: 'lg' } }} />
      </ImperalUIProvider>,
    );
    expect(screen.getByText('Legacy')).toBeTruthy();
    expect(panel()?.style.maxWidth).toBe('42rem');
  });

  it('is announced as a modal to assistive tech', () => {
    renderModal({ title: 'A11y' });
    expect(panel()?.getAttribute('aria-modal')).toBe('true');
  });
});
