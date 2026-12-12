import { act, renderHook } from '@testing-library/react';
import {
  startMobileId,
  checkMobileId,
  startSmartId,
  checkSmartId,
} from '../api';
import { useMobileId } from './useMobileId';
import { useSmartId } from './useSmartId';

jest.mock('../api', () => ({
  startMobileId: jest.fn(),
  checkMobileId: jest.fn(),
  startSmartId: jest.fn(),
  checkSmartId: jest.fn(),
}));

const deferred = () => {
  let resolve;
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
};

const methods = [
  [
    'MobileId',
    useMobileId,
    startMobileId,
    checkMobileId,
    { personalCode: '1', phoneNumber: '2', countryCode: '+372' },
  ],
  [
    'SmartId',
    useSmartId,
    startSmartId,
    checkSmartId,
    { country: 'Estonia', personalCode: '1' },
  ],
];

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.useRealTimers());

describe.each(methods)('%s polling', (_name, useAuth, start, check, params) => {
  const callbacks = () => ({
    setSessionId: jest.fn(),
    setCode: jest.fn(),
    setStatus: jest.fn(),
    onComplete: jest.fn(),
  });

  const begin = async (result, cbs) => {
    await act(async () => {
      await result.current.handleContinue(
        params,
        cbs.setSessionId,
        cbs.setCode,
        cbs.setStatus,
        cbs.onComplete,
      );
    });
  };

  test('ignores a completed response after cancellation', async () => {
    const pending = deferred();
    start.mockResolvedValue({ sessionId: 'old', code: '1234' });
    check.mockReturnValue(pending.promise);
    const { result } = renderHook(useAuth);
    const cbs = callbacks();
    await begin(result, cbs);

    act(() => result.current.handleCancel(cbs.setStatus, cbs.setCode));
    expect(result.current.phase).toBe('idle');
    cbs.setStatus.mockClear();
    cbs.onComplete.mockClear();
    await act(async () => {
      pending.resolve({ complete: true, redirectUrl: '/done' });
    });

    expect(cbs.setStatus).not.toHaveBeenCalled();
    expect(cbs.onComplete).not.toHaveBeenCalled();
  });

  test('starts a new poll while the previous request is still in flight', async () => {
    const oldPoll = deferred();
    const newPoll = deferred();
    start
      .mockResolvedValueOnce({ sessionId: 'old', code: '1234' })
      .mockResolvedValueOnce({ sessionId: 'new', code: '5678' });
    check
      .mockReturnValueOnce(oldPoll.promise)
      .mockReturnValueOnce(newPoll.promise);
    const { result } = renderHook(useAuth);
    const cbs = callbacks();
    await begin(result, cbs);
    await begin(result, cbs);

    expect(check).toHaveBeenNthCalledWith(2, 'new');
    cbs.setStatus.mockClear();
    await act(async () => {
      oldPoll.resolve({ complete: true, redirectUrl: '/old' });
    });
    expect(cbs.setStatus).not.toHaveBeenCalled();
    expect(cbs.onComplete).not.toHaveBeenCalled();

    await act(async () => {
      newPoll.resolve({ complete: true, redirectUrl: '/new' });
    });
    expect(cbs.onComplete).toHaveBeenCalledTimes(1);
    expect(cbs.onComplete).toHaveBeenCalledWith('/new');
  });

  test('ignores a start response after unmount', async () => {
    const pending = deferred();
    start.mockReturnValue(pending.promise);
    const { result, unmount } = renderHook(useAuth);
    const cbs = callbacks();
    let startPromise;
    act(() => {
      startPromise = result.current.handleContinue(
        params,
        cbs.setSessionId,
        cbs.setCode,
        cbs.setStatus,
        cbs.onComplete,
      );
    });
    cbs.setCode.mockClear();
    cbs.setStatus.mockClear();
    unmount();
    await act(async () => {
      pending.resolve({ sessionId: 'old', code: '1234' });
      await startPromise;
    });

    expect(cbs.setSessionId).not.toHaveBeenCalled();
    expect(cbs.setCode).not.toHaveBeenCalled();
    expect(cbs.setStatus).not.toHaveBeenCalled();
    expect(check).not.toHaveBeenCalled();
  });

  test('moves through starting, waiting and complete', async () => {
    const pendingStart = deferred();
    const pendingCheck = deferred();
    start.mockReturnValue(pendingStart.promise);
    check.mockReturnValue(pendingCheck.promise);
    const { result } = renderHook(useAuth);
    const cbs = callbacks();
    let startPromise;
    act(() => {
      startPromise = result.current.handleContinue(
        params,
        cbs.setSessionId,
        cbs.setCode,
        cbs.setStatus,
        cbs.onComplete,
      );
    });
    expect(result.current.phase).toBe('starting');
    await act(async () => {
      pendingStart.resolve({ sessionId: 'session', code: '1234' });
      await startPromise;
    });
    expect(result.current.phase).toBe('waiting');
    await act(async () => {
      pendingCheck.resolve({ complete: true, redirectUrl: '/done' });
    });
    expect(result.current.phase).toBe('complete');
    expect(cbs.onComplete).toHaveBeenCalledWith('/done');
  });

  test.each([
    ['backend error', { error: 'Denied' }, 'Error: Denied'],
    ['missing session', {}, 'Failed to start'],
  ])('reports %s during start', async (_label, response, expected) => {
    start.mockResolvedValue(response);
    const { result } = renderHook(useAuth);
    const cbs = callbacks();
    await begin(result, cbs);
    expect(result.current.phase).toBe('error');
    expect(cbs.setStatus).toHaveBeenCalledWith(
      expect.stringContaining(expected),
    );
    expect(check).not.toHaveBeenCalled();
  });

  test('reports rejected start as an error', async () => {
    start.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(useAuth);
    const cbs = callbacks();
    await begin(result, cbs);
    expect(result.current.phase).toBe('error');
    expect(cbs.setStatus).toHaveBeenCalledWith('Error contacting backend');
  });

  test('sets error for a terminal check response', async () => {
    start.mockResolvedValue({ sessionId: 'session', code: '1234' });
    check.mockResolvedValue({ error: 'Expired' });
    const { result } = renderHook(useAuth);
    const cbs = callbacks();
    await begin(result, cbs);
    await act(async () => {});
    expect(result.current.phase).toBe('error');
    expect(cbs.setStatus).toHaveBeenCalledWith('Error: Expired');
    expect(cbs.onComplete).not.toHaveBeenCalled();
  });

  test('retries a transient check failure while remaining waiting', async () => {
    jest.useFakeTimers();
    start.mockResolvedValue({ sessionId: 'session', code: '1234' });
    check
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ complete: true, redirectUrl: '/done' });
    const { result } = renderHook(useAuth);
    const cbs = callbacks();
    await begin(result, cbs);
    await act(async () => {});
    expect(result.current.phase).toBe('waiting');
    expect(cbs.setStatus).toHaveBeenCalledWith('Error checking status');
    await act(async () => {
      jest.advanceTimersByTime(4000);
    });
    expect(check).toHaveBeenCalledTimes(2);
    expect(result.current.phase).toBe('complete');
  });
});
