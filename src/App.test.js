import { fireEvent, render, screen } from '@testing-library/react';
import App from './App';

jest.mock('@web-eid/web-eid-library/web-eid', () => ({ authenticate: jest.fn() }));

beforeEach(() => localStorage.clear());

test('shows the IdCard login and switches between authentication methods', () => {
  render(<App />);

  expect(screen.getByText('Login with IdCard')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'MobileId' }));
  expect(screen.getByText('Login with MobileId')).toBeInTheDocument();
  expect(localStorage.getItem('activeTab')).toBe('MobileId');

  fireEvent.click(screen.getByRole('button', { name: 'SmartId' }));
  expect(screen.getByText('Login with SmartId')).toBeInTheDocument();
  expect(localStorage.getItem('activeTab')).toBe('SmartId');
});

test('ignores an unknown saved authentication method', () => {
  localStorage.setItem('activeTab', 'unknown');
  render(<App />);

  expect(screen.getByText('Login with IdCard')).toBeInTheDocument();
});
