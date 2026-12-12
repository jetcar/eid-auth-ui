import { act, fireEvent, render, screen } from '@testing-library/react';
import App from './App';

jest.mock(
  './containers/IdCardContainer',
  () =>
    ({ returnUri, onAuthComplete }) => (
      <div>
        <span data-testid="return-uri">{returnUri}</span>
        <button onClick={() => onAuthComplete('#complete')}>
          Finish sign-in
        </button>
        <button onClick={() => onAuthComplete('')}>
          Finish without redirect
        </button>
      </div>
    ),
);
jest.mock('./containers/MobileIdContainer', () => () => <div>Mobile form</div>);
jest.mock('./containers/SmartIdContainer', () => () => <div>Smart form</div>);

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, '', '/');
});

afterEach(() => jest.restoreAllMocks());

const tab = (name) => screen.getByRole('tab', { name });

test('restores a saved method and persists a clicked method', () => {
  localStorage.setItem('activeTab', 'MobileId');
  render(<App />);
  expect(tab(/Mobile-ID/)).toHaveAttribute('aria-selected', 'true');
  expect(tab(/ID-card/)).toHaveAttribute('aria-selected', 'false');
  expect(tab(/Smart-ID/)).toHaveAttribute('aria-selected', 'false');
  expect(tab(/Mobile-ID/)).toHaveAttribute('tabindex', '0');
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Mobile form');

  fireEvent.click(tab(/Smart-ID/));
  expect(tab(/Smart-ID/)).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Smart form');
  expect(localStorage.getItem('activeTab')).toBe('SmartId');
});

test('falls back for unknown or inaccessible saved methods', () => {
  localStorage.setItem('activeTab', 'unknown');
  const view = render(<App />);
  expect(tab(/ID-card/)).toHaveAttribute('aria-selected', 'true');
  view.unmount();

  jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('storage blocked');
  });
  render(<App />);
  expect(tab(/ID-card/)).toHaveAttribute('aria-selected', 'true');
});

test('switches tabs even when saving the choice fails', () => {
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('storage blocked');
  });
  render(<App />);
  fireEvent.click(tab(/Mobile-ID/));
  expect(tab(/Mobile-ID/)).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Mobile form');
});

test('arrow, Home and End keys move selection and focus with wrapping', () => {
  render(<App />);
  fireEvent.keyDown(tab(/ID-card/), { key: 'ArrowLeft' });
  expect(tab(/Smart-ID/)).toHaveFocus();
  fireEvent.keyDown(tab(/Smart-ID/), { key: 'ArrowRight' });
  expect(tab(/ID-card/)).toHaveFocus();
  fireEvent.keyDown(tab(/ID-card/), { key: 'ArrowRight' });
  expect(tab(/Mobile-ID/)).toHaveFocus();
  fireEvent.keyDown(tab(/Mobile-ID/), { key: 'End' });
  expect(tab(/Smart-ID/)).toHaveFocus();
  fireEvent.keyDown(tab(/Smart-ID/), { key: 'Home' });
  expect(tab(/ID-card/)).toHaveFocus();
  expect(tab(/ID-card/)).toHaveAttribute('aria-selected', 'true');
  expect(localStorage.getItem('activeTab')).toBe('IdCard');
});

test('keyboard navigation prevents browser scrolling and keeps tab and panel linked', () => {
  render(<App />);
  expect(
    screen.getByRole('tablist', { name: 'Sign-in method' }),
  ).toBeInTheDocument();
  for (const [name, id] of [
    [/ID-card/, 'IdCard'],
    [/Mobile-ID/, 'MobileId'],
    [/Smart-ID/, 'SmartId'],
  ]) {
    expect(tab(name)).toHaveAttribute('id', `tab-${id}`);
    expect(tab(name)).toHaveAttribute('aria-controls', `panel-${id}`);
    expect(tab(name)).toHaveAttribute('type', 'button');
  }
  const event = new KeyboardEvent('keydown', {
    key: 'ArrowRight',
    bubbles: true,
    cancelable: true,
  });
  act(() => tab(/ID-card/).dispatchEvent(event));
  expect(event.defaultPrevented).toBe(true);
  expect(tab(/Mobile-ID/)).toHaveAttribute('aria-selected', 'true');
  expect(tab(/Mobile-ID/)).toHaveAttribute('tabindex', '0');
  expect(tab(/ID-card/)).toHaveAttribute('tabindex', '-1');
  expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'panel-MobileId');
  expect(screen.getByRole('tabpanel')).toHaveAttribute(
    'aria-labelledby',
    'tab-MobileId',
  );
});

test('each method presents a distinct choice to the user', () => {
  render(<App />);
  expect(tab(/ID-card/)).toHaveTextContent('Card reader');
  expect(tab(/Mobile-ID/)).toHaveTextContent('SIM-based');
  expect(tab(/Smart-ID/)).toHaveTextContent('Mobile app');
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Finish sign-in');
  fireEvent.click(tab(/Mobile-ID/));
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Mobile form');
  fireEvent.click(tab(/Smart-ID/));
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Smart form');
});

test('ignores unrelated keys on tabs', () => {
  render(<App />);
  const card = tab(/ID-card/);
  card.focus();
  const event = new KeyboardEvent('keydown', {
    key: 'Enter',
    bubbles: true,
    cancelable: true,
  });
  card.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(false);
  expect(card).toHaveFocus();
  expect(card).toHaveAttribute('aria-selected', 'true');
  expect(localStorage.getItem('activeTab')).toBeNull();
});

test.each([['return_uri'], ['redirect_uri'], ['returnUrl'], ['redirectUrl']])(
  'uses %s as the service return URL when it is highest priority',
  (highest) => {
    const order = ['return_uri', 'redirect_uri', 'returnUrl', 'redirectUrl'];
    const params = new URLSearchParams();
    order
      .slice(order.indexOf(highest))
      .forEach((key) => params.set(key, `#${key}`));
    window.history.replaceState({}, '', `/?${params}`);
    render(<App />);
    expect(screen.getByTestId('return-uri')).toHaveTextContent(`#${highest}`);
  },
);

test('navigates to a completed sign-in URL only when one is provided', () => {
  const original = Object.getOwnPropertyDescriptor(window, 'location');
  const location = { href: 'https://identity.test/sign-in', search: '' };
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: location,
  });
  try {
    render(<App />);
    fireEvent.click(
      screen.getByRole('button', { name: 'Finish without redirect' }),
    );
    expect(location.href).toBe('https://identity.test/sign-in');
    fireEvent.click(screen.getByRole('button', { name: 'Finish sign-in' }));
    expect(location.href).toBe('#complete');
  } finally {
    Object.defineProperty(window, 'location', original);
  }
});
