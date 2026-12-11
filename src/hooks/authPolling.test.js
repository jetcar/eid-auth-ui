import { act, renderHook } from '@testing-library/react';
import { startMobileId, checkMobileId, startSmartId, checkSmartId } from '../api';
import { useMobileId } from './useMobileId';
import { useSmartId } from './useSmartId';

jest.mock('../api', () => ({
  startMobileId: jest.fn(),
  checkMobileId: jest.fn(),
  startSmartId: jest.fn(),
  checkSmartId: jest.fn()
}));

const deferred = () => {
  let resolve;
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
};

const methods = [
  ['MobileId', useMobileId, startMobileId, checkMobileId, { personalCode: '1', phoneNumber: '2', countryCode: '+372' }],
  ['SmartId', useSmartId, startSmartId, checkSmartId, { country: 'Estonia', personalCode: '1' }]
];

beforeEach(() => jest.clearAllMocks());

describe.each(methods)('%s polling', (_name, useAuth, start, check, params) => {
  const callbacks = () => ({
    setSessionId: jest.fn(),
    setCode: jest.fn(),
    setStatus: jest.fn(),
    onComplete: jest.fn()
  });

  const begin = async (result, cbs) => {
    await act(async () => {
      await result.current.handleContinue(params, cbs.setSessionId, cbs.setCode, cbs.setStatus, cbs.onComplete);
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
    cbs.setStatus.mockClear();
    cbs.onComplete.mockClear();
    await act(async () => { pending.resolve({ complete: true, redirectUrl: '/done' }); });

    expect(cbs.setStatus).not.toHaveBeenCalled();
    expect(cbs.onComplete).not.toHaveBeenCalled();
  });

  test('starts a new poll while the previous request is still in flight', async () => {
    const oldPoll = deferred();
    const newPoll = deferred();
    start.mockResolvedValueOnce({ sessionId: 'old', code: '1234' })
      .mockResolvedValueOnce({ sessionId: 'new', code: '5678' });
    check.mockReturnValueOnce(oldPoll.promise).mockReturnValueOnce(newPoll.promise);
    const { result } = renderHook(useAuth);
    const cbs = callbacks();
    await begin(result, cbs);
    await begin(result, cbs);

    expect(check).toHaveBeenNthCalledWith(2, 'new');
    cbs.setStatus.mockClear();
    await act(async () => { oldPoll.resolve({ complete: true, redirectUrl: '/old' }); });
    expect(cbs.setStatus).not.toHaveBeenCalled();
    expect(cbs.onComplete).not.toHaveBeenCalled();

    await act(async () => { newPoll.resolve({ complete: true, redirectUrl: '/new' }); });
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
      startPromise = result.current.handleContinue(params, cbs.setSessionId, cbs.setCode, cbs.setStatus, cbs.onComplete);
    });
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
});
