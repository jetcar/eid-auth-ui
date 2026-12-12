import { fireEvent, render, screen } from '@testing-library/react';
import App from './App';
jest.mock('@web-eid/web-eid-library/web-eid', () => ({
  authenticate: jest.fn(),
}));
beforeEach(() => localStorage.clear());

test('switches and remembers the authentication method', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('tab', { name: /Mobile-ID/ }));
  expect(screen.getByRole('tab', { name: /Mobile-ID/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(localStorage.getItem('activeTab')).toBe('MobileId');
  fireEvent.click(screen.getByRole('tab', { name: /Smart-ID/ }));
  expect(localStorage.getItem('activeTab')).toBe('SmartId');
});
test('ignores an unknown saved method and supports keyboard navigation', () => {
  localStorage.setItem('activeTab', 'unknown');
  render(<App />);
  const card = screen.getByRole('tab', { name: /ID-card/ });
  expect(card).toHaveAttribute('aria-selected', 'true');
  fireEvent.keyDown(card, { key: 'ArrowLeft' });
  expect(screen.getByRole('tab', { name: /Smart-ID/ })).toHaveFocus();
  fireEvent.keyDown(document.activeElement, { key: 'Home' });
  expect(card).toHaveFocus();
  expect(card).toHaveAttribute('aria-selected', 'true');
});
