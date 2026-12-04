import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DeclarativeRenderer } from './DeclarativeRenderer';

describe('panel declarative renderer boundary', () => {
  it('renders canonical UI under the scoped Imperal host root', () => {
    const { container } = render(
      <DeclarativeRenderer
        node={{ type: 'Alert', props: { message: 'Canonical renderer active', type: 'success' } }}
      />,
    );

    expect(container.querySelector('.imperal-ui')).toBeTruthy();
    expect(screen.getByText('Canonical renderer active')).toBeTruthy();
  });
});
