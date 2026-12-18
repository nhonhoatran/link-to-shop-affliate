import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { GoogleAnalytics } from '@/components/public/google-analytics';

vi.mock('next/script', () => ({ default: 'script' }));

it('omits Google scripts for missing or malformed IDs', () => {
  for (const measurementId of [undefined, '', "G-123');alert(1)"]) {
    expect(render(<GoogleAnalytics measurementId={measurementId} />).container).toBeEmptyDOMElement();
  }
});

it('configures the Google tag once without manual page views', () => {
  const { container } = render(<GoogleAnalytics measurementId="G-123ABC4567" />);
  expect(container.querySelectorAll('script[src]')).toHaveLength(1);
  expect(container.querySelector('script[src]')).toHaveAttribute('src', 'https://www.googletagmanager.com/gtag/js?id=G-123ABC4567');
  expect(container.textContent).toContain("gtag('config', 'G-123ABC4567')");
  expect(container.textContent).not.toContain('page_view');
});
