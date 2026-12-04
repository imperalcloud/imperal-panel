import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import CodeBlock from './CodeBlock';

describe('CodeBlock', () => {
  it('shows the language label and the code', () => {
    render(<CodeBlock language="python">print("hi")</CodeBlock>);
    expect(screen.getByText('python')).toBeInTheDocument();
    expect(screen.getByText(/print/)).toBeInTheDocument();
  });

  it('shows the filename label when provided', () => {
    render(<CodeBlock language="ts" filename="app.ts">const x = 1;</CodeBlock>);
    expect(screen.getByText('app.ts')).toBeInTheDocument();
  });

  it('renders a copy button', () => {
    render(<CodeBlock language="bash">ls</CodeBlock>);
    expect(screen.getByTitle('Copy code')).toBeInTheDocument();
  });
});
