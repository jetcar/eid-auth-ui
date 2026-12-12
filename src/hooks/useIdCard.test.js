import { act, renderHook } from '@testing-library/react';
import * as webeid from '@web-eid/web-eid-library/web-eid';
import { getWebEidChallenge, sendWebEidAuthToken } from '../api';
import { useIdCard } from './useIdCard';

jest.mock('@web-eid/web-eid-library/web-eid', () => ({
  authenticate: jest.fn(),
}));
jest.mock('../api', () => ({
  getWebEidChallenge: jest.fn(),
  sendWebEidAuthToken: jest.fn(),
}));

const deferred = () => {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

beforeEach(() => jest.clearAllMocks());

test('exposes phase and error for a failed login without callbacks', async () => {
  getWebEidChallenge.mockResolvedValue({
    nonce: 'nonce',
    sessionId: 'session',
  });
  webeid.authenticate.mockResolvedValue('token');
  sendWebEidAuthToken.mockResolvedValue({ error: 'Rejected' });
  const { result } = renderHook(useIdCard);
  expect(result.current.phase).toBe('idle');
  await act(async () => {
    await result.current.handleWebEidLogin();
  });
  expect(result.current.phase).toBe('error');
  expect(result.current.error).toBe('Rejected');
});

test('prevents concurrent starts and ignores completion after return', async () => {
  const pending = deferred();
  getWebEidChallenge.mockReturnValue(pending.promise);
  const { result } = renderHook(useIdCard);
  const onComplete = jest.fn();
  let login;
  act(() => {
    login = result.current.handleWebEidLogin(onComplete);
    result.current.handleWebEidLogin(onComplete);
  });
  expect(getWebEidChallenge).toHaveBeenCalledTimes(1);
  expect(result.current.phase).toBe('starting');
  act(() => result.current.handleReturn());
  await act(async () => {
    pending.resolve({ nonce: 'nonce', sessionId: 'session' });
    await login;
  });
  expect(result.current.phase).toBe('idle');
  expect(webeid.authenticate).not.toHaveBeenCalled();
  expect(onComplete).not.toHaveBeenCalled();
});

test('ignores a completed challenge after unmount', async () => {
  const pending = deferred();
  getWebEidChallenge.mockReturnValue(pending.promise);
  const { result, unmount } = renderHook(useIdCard);
  let login;
  act(() => {
    login = result.current.handleWebEidLogin();
  });
  unmount();
  await act(async () => {
    pending.resolve({ nonce: 'nonce', sessionId: 'session' });
    await login;
  });
  expect(webeid.authenticate).not.toHaveBeenCalled();
});

test('completes via callback', async () => {
  getWebEidChallenge.mockResolvedValue({
    nonce: 'nonce',
    sessionId: 'session',
  });
  webeid.authenticate.mockResolvedValue('token');
  sendWebEidAuthToken.mockResolvedValue({ redirectUrl: '/done' });
  const { result } = renderHook(useIdCard);
  const onComplete = jest.fn();
  await act(async () => {
    await result.current.handleWebEidLogin(onComplete);
  });
  expect(result.current.phase).toBe('complete');
  expect(result.current.error).toBe('');
  expect(onComplete).toHaveBeenCalledWith('/done');
});
