import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import MarkdownMessage from './MarkdownMessage';

describe('MarkdownMessage, core', () => {
  it('renders headings, bold, and paragraphs', () => {
    render(<MarkdownMessage content={'# Title\n\nHello **world**.'} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Title' })).toBeInTheDocument();
    expect(screen.getByText('world')).toBeInTheDocument();
  });

  it('renders a GFM table', () => {
    render(<MarkdownMessage content={'| A | B |\n|---|---|\n| 1 | 2 |'} />);
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'A' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '1' })).toBeInTheDocument();
  });

  it('renders external links with target+rel, internal without', () => {
    render(<MarkdownMessage content={'[ext](https://example.com) [in](https://panel.imperal.io/x)'} />);
    const ext = screen.getByRole('link', { name: /ext/ });
    expect(ext).toHaveAttribute('target', '_blank');
    expect(ext).toHaveAttribute('rel', expect.stringContaining('noopener'));
    const inl = screen.getByRole('link', { name: /in/ });
    expect(inl).not.toHaveAttribute('target');
  });

  it('renders inline code', () => {
    render(<MarkdownMessage content={'use `imperal_id` here'} />);
    expect(screen.getByText('imperal_id').tagName.toLowerCase()).toBe('code');
  });

  it('does NOT render raw HTML (no rehype-raw)', () => {
    const { container } = render(<MarkdownMessage content={'<script>alert(1)</script><b>x</b>hi'} />);
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('b')).toBeNull();
  });
});

describe('MarkdownMessage, callouts', () => {
  it('renders a WARNING alert blockquote as a callout', () => {
    render(<MarkdownMessage content={'> [!WARNING]\n> Be careful here.'} />);
    expect(screen.getByText('Warning')).toBeInTheDocument();
    expect(screen.getByText('Be careful here.')).toBeInTheDocument();
  });

  it('renders a plain blockquote normally (no callout label)', () => {
    render(<MarkdownMessage content={'> just a quote'} />);
    expect(screen.queryByText('Warning')).toBeNull();
    expect(screen.getByText('just a quote')).toBeInTheDocument();
  });
});

describe('MarkdownMessage, task lists', () => {
  it('renders GFM task list checkboxes', () => {
    const { container } = render(<MarkdownMessage content={'- [x] done\n- [ ] todo'} />);
    const boxes = container.querySelectorAll('input[type="checkbox"]');
    expect(boxes.length).toBe(2);
    expect((boxes[0] as HTMLInputElement).checked).toBe(true);
    expect((boxes[1] as HTMLInputElement).checked).toBe(false);
  });
});
