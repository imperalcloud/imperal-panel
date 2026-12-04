import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import MobileExtLayout from './MobileExtLayout';

vi.mock('@/components/chat/ExtChatTabs', () => ({
  default: ({ trailing }: any) => <div data-testid="chat">{trailing}</div>,
}));
vi.mock('./MobilePanelSheet', () => ({
  default: ({ open }: any) => (open ? <div data-testid="sheet">sheet</div> : null),
}));

afterEach(() => cleanup());

const base = {
  extId: 'billing', extName: 'Billing',
  userId: 'u', userEmail: 'a@b', userRole: 'user',
  sendRef: { current: null } as any,
  onAction: () => {},
  panels: [{ title: 'Billing', node: { type: 'Text', props: {} } as any }],
};

describe('MobileExtLayout', () => {
  it('shows a Panels button and opens the sheet on click', async () => {
    render(<MobileExtLayout {...base} hasPanels />);
    const btn = screen.getByLabelText('Open panels');
    expect(screen.queryByTestId('sheet')).toBeNull();
    await act(async () => { fireEvent.click(btn); });
    expect(screen.getByTestId('sheet')).toBeDefined();
  });

  it('hides the Panels button when there are no panels', () => {
    render(<MobileExtLayout {...base} hasPanels={false} panels={[]} />);
    expect(screen.queryByLabelText('Open panels')).toBeNull();
  });
});
