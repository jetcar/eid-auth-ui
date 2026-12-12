import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import MobileIdContainer from './MobileIdContainer';
import SmartIdContainer from './SmartIdContainer';
import IdCardContainer from './IdCardContainer';
import * as api from '../api';
import * as webeid from '@web-eid/web-eid-library/web-eid';

jest.mock('../api');
jest.mock('@web-eid/web-eid-library/web-eid', () => ({
  authenticate: jest.fn(),
}));
beforeEach(() => {
  jest.clearAllMocks();
  window.history.replaceState({}, '', '/');
});

test('Mobile-ID sends submitted autofill values and supports cancellation while starting', async () => {
  let finish;
  api.startMobileId.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  render(<MobileIdContainer />);
  // Autofill may change a DOM value without firing React onChange.
  screen.getByLabelText('Personal code').value = '60001019906';
  screen.getByLabelText('Phone number').value = '55512345';
  fireEvent.change(screen.getByLabelText('Phone country code'), {
    target: { value: '+371' },
  });
  // Reapply autofill after the controlled country rerender.
  screen.getByLabelText('Personal code').value = '60001019906';
  screen.getByLabelText('Phone number').value = '55512345';
  fireEvent.submit(
    screen.getByRole('button', { name: 'Continue' }).closest('form'),
  );
  expect(api.startMobileId).toHaveBeenCalledWith({
    personalCode: '60001019906',
    phoneNumber: '55512345',
    countryCode: '+371',
  });
  expect(screen.getByLabelText('Personal code')).toBeDisabled();
  fireEvent.click(
    screen.getByRole('button', { name: 'Cancel authentication' }),
  );
  await act(async () => finish({ sessionId: 'stale', code: '1234' }));
  expect(api.checkMobileId).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Personal code')).toHaveValue('60001019906');
  expect(screen.getByLabelText('Phone number')).toHaveValue('55512345');
  expect(screen.queryByText('1234')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
});

test('Smart-ID submits the country, displays a failure, and allows retry', async () => {
  api.startSmartId.mockResolvedValue({ error: 'Account not found' });
  render(<SmartIdContainer />);
  fireEvent.change(screen.getByLabelText('Country'), {
    target: { value: 'Lithuania' },
  });
  fireEvent.change(screen.getByLabelText('Personal code'), {
    target: { value: '60001019906' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Account not found',
  );
  expect(api.startSmartId).toHaveBeenCalledWith({
    country: 'Lithuania',
    personalCode: '60001019906',
  });
  expect(screen.getByLabelText('Personal code')).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
});

test('verification stays cancellable during a transient polling failure', async () => {
  api.startSmartId.mockResolvedValue({ sessionId: 'session', code: '0123' });
  api.checkSmartId.mockRejectedValue(new Error('offline'));
  render(<SmartIdContainer />);
  fireEvent.change(screen.getByLabelText('Personal code'), {
    target: { value: '60001019906' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByText('0123')).toBeInTheDocument();
  await waitFor(() => expect(api.checkSmartId).toHaveBeenCalled());
  expect(
    screen.getByRole('button', { name: 'Cancel authentication' }),
  ).toBeEnabled();
  expect(screen.getByLabelText('Personal code')).toBeDisabled();
  fireEvent.click(
    screen.getByRole('button', { name: 'Cancel authentication' }),
  );
  expect(screen.queryByText('0123')).not.toBeInTheDocument();
});

test('ID-card passes the redirect to the completion callback rather than a click event', async () => {
  api.getWebEidChallenge.mockResolvedValue({
    nonce: 'nonce',
    sessionId: 'session',
  });
  webeid.authenticate.mockResolvedValue('token');
  api.sendWebEidAuthToken.mockResolvedValue({
    redirectUrl: 'https://service.test/complete',
  });
  const complete = jest.fn();
  render(<IdCardContainer onAuthComplete={complete} />);
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await waitFor(() =>
    expect(complete).toHaveBeenCalledWith('https://service.test/complete'),
  );
  expect(api.sendWebEidAuthToken).toHaveBeenCalledWith('token', 'session');
  expect(screen.getByRole('button', { name: 'Signed in' })).toBeDisabled();
});

test('ID-card displays an inline error and allows retry', async () => {
  api.getWebEidChallenge.mockRejectedValue(
    new Error('Card reader unavailable'),
  );
  render(<IdCardContainer />);
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Card reader unavailable',
  );
  expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
});

test('Mobile-ID applies synchronized values and keeps user edits when props change', () => {
  const view = render(
    <MobileIdContainer syncPersonalCode="initial" syncCountry="Latvia" />,
  );
  expect(screen.getByLabelText('Personal code')).toHaveValue('initial');
  expect(screen.getByLabelText('Phone country code')).toHaveValue('+371');
  fireEvent.change(screen.getByLabelText('Personal code'), {
    target: { value: 'edited' },
  });
  fireEvent.change(screen.getByLabelText('Phone number'), {
    target: { value: '55512345' },
  });
  view.rerender(
    <MobileIdContainer
      syncPersonalCode="replacement"
      syncCountry="Lithuania"
    />,
  );
  expect(screen.getByLabelText('Personal code')).toHaveValue('edited');
  expect(screen.getByLabelText('Phone country code')).toHaveValue('+371');
  expect(screen.getByLabelText('Phone number')).toHaveValue('55512345');
});

test('Smart-ID applies synchronized values and keeps user edits when props change', () => {
  const view = render(
    <SmartIdContainer syncPersonalCode="initial" syncCountry="Lithuania" />,
  );
  expect(screen.getByLabelText('Personal code')).toHaveValue('initial');
  expect(screen.getByLabelText('Country')).toHaveValue('Lithuania');
  fireEvent.change(screen.getByLabelText('Personal code'), {
    target: { value: 'edited' },
  });
  fireEvent.change(screen.getByLabelText('Country'), {
    target: { value: 'Latvia' },
  });
  view.rerender(
    <SmartIdContainer syncPersonalCode="replacement" syncCountry="Estonia" />,
  );
  expect(screen.getByLabelText('Personal code')).toHaveValue('edited');
  expect(screen.getByLabelText('Country')).toHaveValue('Latvia');
});

test('Mobile-ID shows the verification code, then completes and reports its redirect', async () => {
  api.startMobileId.mockResolvedValue({ sessionId: 'session', code: '4321' });
  let finish;
  api.checkMobileId.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const complete = jest.fn();
  render(<MobileIdContainer onAuthComplete={complete} />);
  fireEvent.change(screen.getByLabelText('Personal code'), {
    target: { value: '60001019906' },
  });
  fireEvent.change(screen.getByLabelText('Phone number'), {
    target: { value: '55512345' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByText('4321')).toBeInTheDocument();
  expect(screen.getByLabelText('Personal code')).toBeDisabled();
  await act(async () => finish({ complete: true, redirectUrl: '#signed-in' }));
  await waitFor(() => expect(complete).toHaveBeenCalledWith('#signed-in'));
  expect(api.checkMobileId).toHaveBeenCalledWith('session');
  expect(screen.getByText('Authentication complete!')).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Continue' }),
  ).not.toBeInTheDocument();
});

test('Smart-ID keeps autofilled data after cancellation and does not report late completion', async () => {
  let finish;
  api.startSmartId.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const complete = jest.fn();
  render(<SmartIdContainer onAuthComplete={complete} />);
  screen.getByLabelText('Personal code').value = '60001019906';
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByLabelText('Personal code')).toBeDisabled();
  fireEvent.click(
    screen.getByRole('button', { name: 'Cancel authentication' }),
  );
  await act(async () => finish({ sessionId: 'stale', code: '0000' }));
  expect(api.checkSmartId).not.toHaveBeenCalled();
  expect(complete).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Personal code')).toHaveValue('60001019906');
  expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
});

test('ID-card returns to the service URL', () => {
  render(<IdCardContainer returnUri="#service" />);
  fireEvent.click(screen.getByRole('button', { name: /Return to service/ }));
  expect(window.location.hash).toBe('#service');
});

test.each([MobileIdContainer, SmartIdContainer])(
  'phone login starts without stale feedback',
  (Component) => {
    render(<Component />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  },
);

test('Mobile-ID returns to the service and ignores a late start response', async () => {
  let finishStart;
  api.startMobileId.mockImplementation(
    () =>
      new Promise((resolve) => {
        finishStart = resolve;
      }),
  );
  const complete = jest.fn();
  render(
    <MobileIdContainer returnUri="#mobile-service" onAuthComplete={complete} />,
  );
  fireEvent.change(screen.getByLabelText('Personal code'), {
    target: { value: '60001019906' },
  });
  fireEvent.change(screen.getByLabelText('Phone number'), {
    target: { value: '55512345' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(
    screen.getByRole('button', { name: /Return to service/ }),
  ).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: /Return to service/ }));
  expect(window.location.hash).toBe('#mobile-service');
  await act(async () => finishStart({ sessionId: 'stale', code: '4321' }));
  expect(api.checkMobileId).not.toHaveBeenCalled();
  expect(complete).not.toHaveBeenCalled();
});

test('Smart-ID returns to the service and ignores a late polling response', async () => {
  api.startSmartId.mockResolvedValue({ sessionId: 'session', code: '0123' });
  let finishCheck;
  api.checkSmartId.mockImplementation(
    () =>
      new Promise((resolve) => {
        finishCheck = resolve;
      }),
  );
  const complete = jest.fn();
  render(
    <SmartIdContainer returnUri="#smart-service" onAuthComplete={complete} />,
  );
  fireEvent.change(screen.getByLabelText('Personal code'), {
    target: { value: '60001019906' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByText('0123')).toBeInTheDocument();
  expect(api.checkSmartId).toHaveBeenCalledWith('session');
  fireEvent.click(screen.getByRole('button', { name: /Return to service/ }));
  expect(window.location.hash).toBe('#smart-service');
  await act(async () =>
    finishCheck({ complete: true, redirectUrl: '#signed-in' }),
  );
  expect(complete).not.toHaveBeenCalled();
  expect(
    screen.queryByText('Authentication complete!'),
  ).not.toBeInTheDocument();
});

test('Mobile-ID syncs newly supplied values but preserves later user edits', () => {
  const view = render(<MobileIdContainer syncPersonalCode="" syncCountry="" />);
  expect(screen.getByLabelText('Personal code')).toHaveValue('');
  expect(screen.getByLabelText('Phone number')).toHaveValue('');
  expect(screen.getByLabelText('Phone country code')).toHaveValue('+372');

  view.rerender(
    <MobileIdContainer syncPersonalCode="from-service" syncCountry="Latvia" />,
  );
  expect(screen.getByLabelText('Personal code')).toHaveValue('from-service');
  expect(screen.getByLabelText('Phone country code')).toHaveValue('+371');

  fireEvent.change(screen.getByLabelText('Personal code'), {
    target: { value: 'user-code' },
  });
  fireEvent.change(screen.getByLabelText('Phone number'), {
    target: { value: '55512345' },
  });
  fireEvent.change(screen.getByLabelText('Phone country code'), {
    target: { value: '+370' },
  });
  view.rerender(
    <MobileIdContainer syncPersonalCode="new-code" syncCountry="Estonia" />,
  );
  expect(screen.getByLabelText('Personal code')).toHaveValue('user-code');
  expect(screen.getByLabelText('Phone number')).toHaveValue('55512345');
  expect(screen.getByLabelText('Phone country code')).toHaveValue('+370');
});

test('Smart-ID syncs newly supplied values but preserves later user edits', () => {
  const view = render(<SmartIdContainer syncPersonalCode="" syncCountry="" />);
  expect(screen.getByLabelText('Personal code')).toHaveValue('');
  expect(screen.getByLabelText('Country')).toHaveValue('Estonia');

  view.rerender(
    <SmartIdContainer
      syncPersonalCode="from-service"
      syncCountry="Lithuania"
    />,
  );
  expect(screen.getByLabelText('Personal code')).toHaveValue('from-service');
  expect(screen.getByLabelText('Country')).toHaveValue('Lithuania');

  fireEvent.change(screen.getByLabelText('Personal code'), {
    target: { value: 'user-code' },
  });
  fireEvent.change(screen.getByLabelText('Country'), {
    target: { value: 'Latvia' },
  });
  view.rerender(
    <SmartIdContainer syncPersonalCode="new-code" syncCountry="Estonia" />,
  );
  expect(screen.getByLabelText('Personal code')).toHaveValue('user-code');
  expect(screen.getByLabelText('Country')).toHaveValue('Latvia');
});
