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
beforeEach(() => jest.clearAllMocks());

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
