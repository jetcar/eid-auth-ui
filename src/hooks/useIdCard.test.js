import { StrictMode } from 'react';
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
  let reject;
  const promise = new Promise((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
};

beforeEach(() => {
  jest.clearAllMocks();
  window.history.replaceState({}, '', '/');
});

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

test('forwards challenge nonce, browser language, token and session, then navigates without a callback', async () => {
  getWebEidChallenge.mockResolvedValue({
    nonce: 'one-time-nonce',
    sessionId: 'session-42',
  });
  webeid.authenticate.mockResolvedValue('signed-token');
  sendWebEidAuthToken.mockResolvedValue({ redirectUrl: '#signed-in' });
  const { result } = renderHook(useIdCard);
  await act(async () => {
    await result.current.handleWebEidLogin();
  });
  expect(webeid.authenticate).toHaveBeenCalledWith('one-time-nonce', {
    lang: navigator.language.slice(0, 2),
  });
  expect(sendWebEidAuthToken).toHaveBeenCalledWith(
    'signed-token',
    'session-42',
  );
  expect(window.location.hash).toBe('#signed-in');
  expect(result.current.phase).toBe('complete');
});

test('shows waiting while Web eID authentication is pending', async () => {
  const pending = deferred();
  getWebEidChallenge.mockResolvedValue({
    nonce: 'nonce',
    sessionId: 'session',
  });
  webeid.authenticate.mockReturnValue(pending.promise);
  sendWebEidAuthToken.mockResolvedValue({ redirectUrl: '#done' });
  const { result } = renderHook(useIdCard);
  let login;
  await act(async () => {
    login = result.current.handleWebEidLogin(jest.fn());
    await Promise.resolve();
  });
  expect(result.current.phase).toBe('waiting');
  await act(async () => {
    pending.resolve('token');
    await login;
  });
  expect(result.current.phase).toBe('complete');
});

test.each([
  [{}, 'Web eID login failed'],
  [undefined, 'Web eID login failed'],
  [{ error: 'Server rejected token' }, 'Server rejected token'],
])(
  'reports missing redirect as an error and calls the error callback',
  async (response, expected) => {
    getWebEidChallenge.mockResolvedValue({
      nonce: 'nonce',
      sessionId: 'session',
    });
    webeid.authenticate.mockResolvedValue('token');
    sendWebEidAuthToken.mockResolvedValue(response);
    const onError = jest.fn();
    const onComplete = jest.fn();
    const { result } = renderHook(useIdCard);
    await act(async () => {
      await result.current.handleWebEidLogin(onComplete, onError);
    });
    expect(result.current.phase).toBe('error');
    expect(result.current.error).toBe(expected);
    expect(onError).toHaveBeenCalledWith(expected);
    expect(onComplete).not.toHaveBeenCalled();
  },
);

test.each([
  [new Error('Reader unavailable'), 'Reader unavailable'],
  [undefined, 'Web eID authentication failed'],
])(
  'reports rejected authentication, including missing error details',
  async (failure, expected) => {
    getWebEidChallenge.mockResolvedValue({
      nonce: 'nonce',
      sessionId: 'session',
    });
    webeid.authenticate.mockRejectedValue(failure);
    const onError = jest.fn();
    const { result } = renderHook(useIdCard);
    await act(async () => {
      await result.current.handleWebEidLogin(undefined, onError);
    });
    expect(result.current.phase).toBe('error');
    expect(result.current.error).toBe(expected);
    expect(onError).toHaveBeenCalledWith(expected);
    expect(sendWebEidAuthToken).not.toHaveBeenCalled();
  },
);

test('a retry clears the previous error before its challenge completes', async () => {
  getWebEidChallenge.mockRejectedValueOnce(new Error('Try again'));
  const pending = deferred();
  getWebEidChallenge.mockReturnValueOnce(pending.promise);
  const { result } = renderHook(useIdCard);
  await act(async () => {
    await result.current.handleWebEidLogin();
  });
  expect(result.current.error).toBe('Try again');
  let retry;
  act(() => {
    retry = result.current.handleWebEidLogin();
  });
  expect(result.current.phase).toBe('starting');
  expect(result.current.error).toBe('');
  act(() => result.current.handleReturn());
  await act(async () => {
    pending.resolve({ nonce: 'stale', sessionId: 'old' });
    await retry;
  });
});

test('return ignores late authentication rejection and allows a new request', async () => {
  const oldAuth = deferred();
  getWebEidChallenge.mockResolvedValueOnce({
    nonce: 'old',
    sessionId: 'old-session',
  });
  getWebEidChallenge.mockResolvedValueOnce({
    nonce: 'new',
    sessionId: 'new-session',
  });
  webeid.authenticate.mockReturnValueOnce(oldAuth.promise);
  webeid.authenticate.mockResolvedValueOnce('new-token');
  sendWebEidAuthToken.mockResolvedValue({ redirectUrl: '#new' });
  const onError = jest.fn();
  const onComplete = jest.fn();
  const { result } = renderHook(useIdCard);
  let oldLogin;
  await act(async () => {
    oldLogin = result.current.handleWebEidLogin(onComplete, onError);
    await Promise.resolve();
  });
  act(() => result.current.handleReturn());
  await act(async () => {
    await result.current.handleWebEidLogin(onComplete, onError);
  });
  await act(async () => {
    oldAuth.reject(new Error('old failure'));
    await oldLogin;
  });
  expect(onComplete).toHaveBeenCalledTimes(1);
  expect(onComplete).toHaveBeenCalledWith('#new');
  expect(onError).not.toHaveBeenCalled();
  expect(result.current.phase).toBe('complete');
  expect(sendWebEidAuthToken).toHaveBeenCalledTimes(1);
});

test('unmount ignores a late token response', async () => {
  const pending = deferred();
  getWebEidChallenge.mockResolvedValue({
    nonce: 'nonce',
    sessionId: 'session',
  });
  webeid.authenticate.mockResolvedValue('token');
  sendWebEidAuthToken.mockReturnValue(pending.promise);
  const onComplete = jest.fn();
  const onError = jest.fn();
  const { result, unmount } = renderHook(useIdCard);
  let login;
  await act(async () => {
    login = result.current.handleWebEidLogin(onComplete, onError);
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(sendWebEidAuthToken).toHaveBeenCalledTimes(1);
  unmount();
  await act(async () => {
    pending.resolve({ redirectUrl: '#stale' });
    await login;
  });
  expect(onComplete).not.toHaveBeenCalled();
  expect(onError).not.toHaveBeenCalled();
  expect(window.location.hash).toBe('');
});

test.each(['resolve', 'reject'])(
  'unmount ignores a late Web eID %s',
  async (settle) => {
    const pending = deferred();
    getWebEidChallenge.mockResolvedValue({
      nonce: 'nonce',
      sessionId: 'session',
    });
    webeid.authenticate.mockReturnValue(pending.promise);
    const onComplete = jest.fn();
    const onError = jest.fn();
    const { result, unmount } = renderHook(useIdCard);
    let login;
    await act(async () => {
      login = result.current.handleWebEidLogin(onComplete, onError);
      await Promise.resolve();
    });
    expect(result.current.phase).toBe('waiting');
    unmount();
    await act(async () => {
      if (settle === 'resolve') pending.resolve('stale-token');
      else pending.reject(new Error('stale failure'));
      await login;
    });
    expect(sendWebEidAuthToken).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  },
);

test.each(['resolve', 'reject'])(
  'return ignores an old token %s while a new login completes',
  async (settle) => {
    const oldToken = deferred();
    getWebEidChallenge
      .mockResolvedValueOnce({ nonce: 'old', sessionId: 'old-session' })
      .mockResolvedValueOnce({ nonce: 'new', sessionId: 'new-session' });
    webeid.authenticate
      .mockResolvedValueOnce('old-token')
      .mockResolvedValueOnce('new-token');
    sendWebEidAuthToken
      .mockReturnValueOnce(oldToken.promise)
      .mockResolvedValueOnce({ redirectUrl: '#new' });
    const onComplete = jest.fn();
    const onError = jest.fn();
    const { result } = renderHook(useIdCard);
    let oldLogin;
    await act(async () => {
      oldLogin = result.current.handleWebEidLogin(onComplete, onError);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(sendWebEidAuthToken).toHaveBeenCalledWith(
      'old-token',
      'old-session',
    );
    act(() => result.current.handleReturn());
    await act(async () => {
      await result.current.handleWebEidLogin(onComplete, onError);
    });
    await act(async () => {
      if (settle === 'resolve') oldToken.resolve({ redirectUrl: '#old' });
      else oldToken.reject(new Error('old failure'));
      await oldLogin;
    });
    expect(sendWebEidAuthToken).toHaveBeenCalledWith(
      'new-token',
      'new-session',
    );
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith('#new');
    expect(onError).not.toHaveBeenCalled();
    expect(result.current.phase).toBe('complete');
  },
);

test('unmount ignores a late token rejection', async () => {
  const pending = deferred();
  getWebEidChallenge.mockResolvedValue({
    nonce: 'nonce',
    sessionId: 'session',
  });
  webeid.authenticate.mockResolvedValue('token');
  sendWebEidAuthToken.mockReturnValue(pending.promise);
  const onError = jest.fn();
  const { result, unmount } = renderHook(useIdCard);
  let login;
  await act(async () => {
    login = result.current.handleWebEidLogin(undefined, onError);
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(sendWebEidAuthToken).toHaveBeenCalledTimes(1);
  unmount();
  await act(async () => {
    pending.reject(new Error('stale failure'));
    await login;
  });
  expect(onError).not.toHaveBeenCalled();
});

test('works after StrictMode replays effect setup and cleanup', async () => {
  getWebEidChallenge.mockResolvedValue({
    nonce: 'nonce',
    sessionId: 'session',
  });
  webeid.authenticate.mockResolvedValue('token');
  sendWebEidAuthToken.mockResolvedValue({ redirectUrl: '#done' });
  const onComplete = jest.fn();
  const { result } = renderHook(useIdCard, {
    wrapper: ({ children }) => <StrictMode>{children}</StrictMode>,
  });
  await act(async () => {
    await result.current.handleWebEidLogin(onComplete);
  });
  expect(onComplete).toHaveBeenCalledWith('#done');
  expect(result.current.phase).toBe('complete');
});

test('a stale finally cannot unlock a newer login that is still in flight', async () => {
  const old = deferred();
  const current = deferred();
  getWebEidChallenge
    .mockReturnValueOnce(old.promise)
    .mockReturnValueOnce(current.promise);
  const complete = jest.fn();
  const { result } = renderHook(useIdCard);
  let first, second;
  act(() => {
    first = result.current.handleWebEidLogin(complete);
  });
  act(() => result.current.handleReturn());
  act(() => {
    second = result.current.handleWebEidLogin(complete);
  });
  await act(async () => {
    old.resolve({ nonce: 'old', sessionId: 'old-session' });
    await first;
  });
  await act(async () => {
    await result.current.handleWebEidLogin(complete);
  });
  expect(getWebEidChallenge).toHaveBeenCalledTimes(2);
  expect(result.current.phase).toBe('starting');
  webeid.authenticate.mockResolvedValue('current-token');
  sendWebEidAuthToken.mockResolvedValue({ redirectUrl: '#current' });
  await act(async () => {
    current.resolve({ nonce: 'current', sessionId: 'current-session' });
    await second;
  });
  expect(complete).toHaveBeenCalledTimes(1);
  expect(complete).toHaveBeenCalledWith('#current');
});

test('return clears the error without navigating when no service URL exists', async () => {
  getWebEidChallenge.mockRejectedValue(new Error('Failed'));
  const { result } = renderHook(useIdCard);
  expect(result.current.error).toBe('');
  const original = Object.getOwnPropertyDescriptor(window, 'location');
  const location = { href: 'https://identity.test/sign-in' };
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: location,
  });
  try {
    await act(async () => {
      await result.current.handleWebEidLogin();
    });
    expect(result.current.error).toBe('Failed');
    act(() => result.current.handleReturn());
    expect(result.current.phase).toBe('idle');
    expect(result.current.error).toBe('');
    expect(location.href).toBe('https://identity.test/sign-in');
  } finally {
    Object.defineProperty(window, 'location', original);
  }
});
