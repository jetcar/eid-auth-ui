import { StrictMode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { useMobileId } from './useMobileId';
import { useSmartId } from './useSmartId';
import * as api from '../api';

jest.mock('../api');
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
};
const methods = [
  [
    'MobileId',
    useMobileId,
    api.startMobileId,
    api.checkMobileId,
    { personalCode: '123', phoneNumber: '55512345', countryCode: '+372' },
  ],
  [
    'SmartId',
    useSmartId,
    api.startSmartId,
    api.checkSmartId,
    { personalCode: '123', country: 'Estonia' },
  ],
];
beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers('legacy');
});
afterEach(() => jest.useRealTimers());

describe.each(methods)(
  '%s lifecycle',
  (name, useAuth, start, check, params) => {
    const setup = (options) => {
      start.mockResolvedValue({ sessionId: 'session', code: '0123' });
      check.mockResolvedValue({ complete: false });
      const hook = renderHook(useAuth, options);
      const callbacks = {
        session: jest.fn(),
        code: jest.fn(),
        status: jest.fn(),
        complete: jest.fn(),
      };
      const begin = () =>
        hook.result.current.handleContinue(
          params,
          callbacks.session,
          callbacks.code,
          callbacks.status,
          callbacks.complete,
        );
      return { ...hook, ...callbacks, begin };
    };

    test('polls only after the interval and completes once', async () => {
      const h = setup();
      expect(h.result.current.phase).toBe('idle');
      await act(async () => {
        await h.begin();
      });
      expect(start).toHaveBeenCalledWith(params);
      expect(h.session).toHaveBeenCalledWith('session');
      expect(h.code).toHaveBeenLastCalledWith('0123');
      expect(h.status).toHaveBeenLastCalledWith(
        'Waiting for authentication...',
      );
      expect(check).toHaveBeenCalledWith('session');
      await act(async () => {
        jest.advanceTimersByTime(3999);
      });
      expect(check).toHaveBeenCalledTimes(1);
      check.mockResolvedValue({ complete: true, redirectUrl: '/done' });
      await act(async () => {
        jest.advanceTimersByTime(1);
      });
      expect(check).toHaveBeenCalledTimes(2);
      expect(h.complete).toHaveBeenCalledTimes(1);
      expect(h.complete).toHaveBeenCalledWith('/done');
      expect(h.status).toHaveBeenLastCalledWith('Authentication complete!');
      await act(async () => {
        jest.advanceTimersByTime(20000);
      });
      expect(check).toHaveBeenCalledTimes(2);
      expect(jest.getTimerCount()).toBe(0);
    });

    test.each(['cancel', 'return', 'unmount'])(
      '%s cancels queued polling',
      async (action) => {
        const h = setup();
        await act(async () => {
          await h.begin();
        });
        expect(jest.getTimerCount()).toBe(1);
        const reset = jest.fn();
        act(() => {
          if (action === 'cancel')
            h.result.current.handleCancel(h.status, h.code);
          if (action === 'return') h.result.current.handleReturn('', reset);
          if (action === 'unmount') h.unmount();
        });
        expect(jest.getTimerCount()).toBe(0);
        if (action !== 'unmount') expect(h.result.current.phase).toBe('idle');
        if (action === 'cancel') {
          expect(h.code).toHaveBeenLastCalledWith('');
          expect(h.status).toHaveBeenLastCalledWith('Authentication cancelled');
        }
        if (action === 'return') expect(reset).toHaveBeenCalledTimes(1);
        await act(async () => {
          jest.advanceTimersByTime(10000);
        });
        expect(check).toHaveBeenCalledTimes(1);
      },
    );

    test.each(['resolve', 'reject'])(
      'ignores a stale start %s after a replacement request',
      async (outcome) => {
        const h = setup();
        const old = deferred();
        start.mockReturnValueOnce(old.promise);
        let pending;
        act(() => {
          pending = h.begin();
        });
        await act(async () => {
          await h.begin();
        });
        h.status.mockClear();
        h.code.mockClear();
        h.session.mockClear();
        await act(async () => {
          if (outcome === 'resolve')
            old.resolve({ sessionId: 'stale', code: '9999' });
          else old.reject(new Error('stale failure'));
          await pending;
        });
        expect(h.result.current.phase).toBe('waiting');
        expect(h.status).not.toHaveBeenCalled();
        expect(h.code).not.toHaveBeenCalled();
        expect(h.session).not.toHaveBeenCalled();
        expect(check).toHaveBeenCalledTimes(1);
      },
    );

    test.each(['cancel', 'unmount'])(
      'ignores a rejected in-flight poll after %s',
      async (action) => {
        const h = setup();
        const pending = deferred();
        check.mockReturnValue(pending.promise);
        await act(async () => {
          await h.begin();
        });
        act(() => {
          if (action === 'cancel')
            h.result.current.handleCancel(h.status, h.code);
          else h.unmount();
        });
        h.status.mockClear();
        await act(async () => {
          pending.reject(new Error('late failure'));
        });
        expect(h.status).not.toHaveBeenCalled();
        expect(h.complete).not.toHaveBeenCalled();
        expect(jest.getTimerCount()).toBe(0);
      },
    );

    test('does not overlap slow polling requests', async () => {
      const h = setup();
      const pending = deferred();
      check.mockReturnValueOnce(pending.promise);
      await act(async () => {
        await h.begin();
      });
      expect(h.status).toHaveBeenLastCalledWith('');
      await act(async () => {
        jest.advanceTimersByTime(20000);
      });
      expect(check).toHaveBeenCalledTimes(1);
      await act(async () => {
        pending.resolve({ complete: false });
      });
      await act(async () => {
        jest.advanceTimersByTime(4000);
      });
      expect(check).toHaveBeenCalledTimes(2);
    });

    test('terminal errors do not retry and a new attempt clears stale feedback', async () => {
      const h = setup();
      check.mockResolvedValueOnce({
        error: 'Denied',
        complete: true,
        redirectUrl: '/wrong',
      });
      await act(async () => {
        await h.begin();
      });
      expect(h.status).toHaveBeenLastCalledWith('Error: Denied');
      expect(h.complete).not.toHaveBeenCalled();
      expect(h.result.current.phase).toBe('error');
      expect(jest.getTimerCount()).toBe(0);
      const pending = deferred();
      start.mockReturnValueOnce(pending.promise);
      let promise;
      act(() => {
        promise = h.begin();
      });
      expect(h.status).toHaveBeenLastCalledWith('');
      expect(h.code).toHaveBeenLastCalledWith('');
      expect(h.result.current.phase).toBe('starting');
      await act(async () => {
        pending.resolve(null);
        await promise;
      });
      expect(h.status).toHaveBeenLastCalledWith(
        `Failed to start ${name} authentication.`,
      );
      expect(h.result.current.phase).toBe('error');
    });

    test('supports missing completion and reset callbacks', async () => {
      const h = setup();
      check.mockResolvedValue({ complete: true, redirectUrl: '/done' });
      await act(async () => {
        await h.result.current.handleContinue(
          params,
          h.session,
          h.code,
          h.status,
        );
      });
      expect(h.result.current.phase).toBe('complete');
      expect(h.status).toHaveBeenLastCalledWith('Authentication complete!');
      act(() => h.result.current.handleReturn());
      expect(h.result.current.phase).toBe('idle');
    });

    test('does not restart completed authentication when the redirect callback throws', async () => {
      const h = setup();
      check.mockResolvedValue({ complete: true, redirectUrl: '/done' });
      h.complete.mockImplementation(() => {
        throw new Error('Navigation unavailable');
      });
      await act(async () => {
        await h.begin();
      });
      expect(h.result.current.phase).toBe('complete');
      expect(h.status).toHaveBeenLastCalledWith('Authentication complete!');
      expect(h.complete).toHaveBeenCalledTimes(1);
      expect(jest.getTimerCount()).toBe(0);
      await act(async () => {
        jest.advanceTimersByTime(8000);
      });
      expect(check).toHaveBeenCalledTimes(1);
    });

    test('works with StrictMode effect cleanup and remount', async () => {
      const h = setup({ wrapper: StrictMode });
      await act(async () => {
        await h.begin();
      });
      expect(h.result.current.phase).toBe('waiting');
      expect(check).toHaveBeenCalledTimes(1);
    });

    test('return navigates to the service and stops polling without resetting form', async () => {
      const h = setup();
      await act(async () => {
        await h.begin();
      });
      const original = Object.getOwnPropertyDescriptor(window, 'location');
      const location = { href: '' };
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: location,
      });
      try {
        const reset = jest.fn();
        act(() =>
          h.result.current.handleReturn('https://service.test/return', reset),
        );
        expect(location.href).toBe('https://service.test/return');
        expect(reset).not.toHaveBeenCalled();
        expect(h.result.current.phase).toBe('idle');
        expect(jest.getTimerCount()).toBe(0);
      } finally {
        Object.defineProperty(window, 'location', original);
      }
    });
  },
);
