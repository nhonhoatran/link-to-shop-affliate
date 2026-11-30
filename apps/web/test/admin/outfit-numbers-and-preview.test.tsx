import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LivePreviewPanel } from '@/components/admin/live-preview-panel';
import { OutfitShortLink } from '@/components/admin/outfit-short-link';
import { fromAdminOutfit, toOutfitInput, type EditorItem } from '@/hooks/admin/editor-state';
import { makeAdminOutfit } from './admin-outfit-fixture';

vi.mock('@/components/lookbook', () => ({ LookbookLayout: () => null }));

describe('OutfitShortLink', () => {
  it('builds the link from the given public origin, not from the admin host', () => {
    render(<OutfitShortLink number="15" origin="https://under30ss.vn/" />);
    expect(screen.getByText('https://under30ss.vn/15')).toBeInTheDocument();
  });

  it('renders nothing without a number', () => {
    const { container } = render(<OutfitShortLink number="" origin="https://under30ss.vn" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('outfit number text', () => {
  const withNumber = (number: string) => ({ ...fromAdminOutfit(makeAdminOutfit()), number });

  it.each([
    ['15', 15],
    ['1e3', -1],
    ['0x10', -1],
    ['015', -1],
    ['12.5', -1],
  ])('reads %j as %d for the shared schema', (text, expected) => {
    expect(toOutfitInput(withNumber(text)).number).toBe(expected);
  });
});

describe('LivePreviewPanel missing-anchor warning', () => {
  it('counts only visible items without an anchor', () => {
    const state = fromAdminOutfit(makeAdminOutfit());
    const items = state.items.map((item, index) => ({ ...item, anchor: undefined, hidden: index === 0 }));
    render(<LivePreviewPanel state={{ ...state, items }} />);
    expect(screen.getByText(new RegExp(`^${items.length - 1} món chưa đặt điểm`))).toBeInTheDocument();
  });

  it('says nothing when the only item without an anchor is hidden', () => {
    const state = fromAdminOutfit(makeAdminOutfit());
    const items: EditorItem[] = state.items.map((item) => ({ ...item, anchor: item.anchor ?? { x: 10, y: 10 } }));
    items[0] = { ...items[0]!, anchor: undefined, hidden: true };
    render(<LivePreviewPanel state={{ ...state, items }} />);
    expect(screen.queryByText(/chưa đặt điểm/)).not.toBeInTheDocument();
  });
});
