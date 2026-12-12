import {
  checkMobileId,
  checkSmartId,
  getWebEidChallenge,
  sendWebEidAuthToken,
  startMobileId,
  startSmartId,
} from './api';

const setSearch = (search = '') => {
  window.history.replaceState({}, '', `/${search}`);
};

const response = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: jest.fn().mockResolvedValue(body),
});

const requests = [
  {
    name: 'Mobile-ID start',
    call: () =>
      startMobileId({
        personalCode: '123 45',
        phoneNumber: '+372 555&1',
        countryCode: 'EE',
      }),
    url: 'mobileid/start?personalCode=123+45&phoneNumber=%2B372+555%261&countryCode=EE&state=a+b%26c&state=last&nonce=n%2B1',
    options: { method: 'POST' },
    error: 'POST /mobileid/start server error: 503',
  },
  {
    name: 'Mobile-ID check',
    call: () => checkMobileId('s+&=#?'),
    url: 'mobileid/check?sessionId=s%2B%26%3D%23%3F&state=a+b%26c&state=last&nonce=n%2B1',
    options: undefined,
    error: 'GET /mobileid/check server error: 503',
  },
  {
    name: 'Smart-ID start',
    call: () => startSmartId({ country: 'E E', personalCode: '3+7&9' }),
    url: 'smartid/start?country=E+E&personalCode=3%2B7%269&state=a+b%26c&state=last&nonce=n%2B1',
    options: { method: 'POST' },
    error: 'POST /smartid/start server error: 503',
  },
  {
    name: 'Smart-ID check',
    call: () => checkSmartId('s+&=#?'),
    url: 'smartid/check?sessionId=s%2B%26%3D%23%3F&state=a+b%26c&state=last&nonce=n%2B1',
    options: undefined,
    error: 'GET /smartid/check server error: 503',
  },
  {
    name: 'Web eID challenge',
    call: () => getWebEidChallenge(),
    url: 'idlogin/challenge?state=a+b%26c&state=last&nonce=n%2B1',
    options: { method: 'GET', headers: { 'Content-Type': 'application/json' } },
    error: 'GET /idlogin/challenge server error: 503',
    project: true,
  },
  {
    name: 'Web eID login',
    call: () => sendWebEidAuthToken('signed.token', 'session +/&'),
    url: 'idlogin/login?state=a+b%26c&state=last&nonce=n%2B1&sessionId=session%20%2B%2F%26',
    options: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ authToken: 'signed.token' }),
    },
    error: 'POST /idlogin/login server error: 503',
  },
];

const originalFetch = global.fetch;

beforeEach(() => {
  setSearch('?state=a+b%26c&state=last&nonce=n%2B1');
  global.fetch = jest.fn();
});

afterEach(() => {
  setSearch();
  global.fetch = originalFetch;
});

describe.each(requests)('$name', ({ call, url, options, error, project }) => {
  test('sends the exact request and returns parsed JSON', async () => {
    const body = {
      nonce: 'challenge-nonce',
      sessionId: 'session-from-server',
      extra: 'ignored for challenge',
    };
    const res = response(body);
    global.fetch.mockResolvedValue(res);

    expect(await call()).toEqual(
      project
        ? {
            nonce: 'challenge-nonce',
            sessionId: 'session-from-server',
          }
        : body,
    );
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith(
      url,
      ...(options === undefined ? [] : [options]),
    );
    expect(res.json).toHaveBeenCalledTimes(1);
  });

  test('reports a non-OK response without parsing its body', async () => {
    const res = response({ error: 'unavailable' }, 503);
    global.fetch.mockResolvedValue(res);

    await expect(call()).rejects.toThrow(error);
    expect(global.fetch).toHaveBeenCalledWith(
      url,
      ...(options === undefined ? [] : [options]),
    );
    expect(res.json).not.toHaveBeenCalled();
  });

  test('propagates network and JSON parse failures', async () => {
    const networkError = new TypeError('network disconnected');
    global.fetch.mockRejectedValueOnce(networkError);
    await expect(call()).rejects.toBe(networkError);

    const jsonError = new SyntaxError('invalid JSON');
    const res = {
      ok: true,
      status: 200,
      json: jest.fn().mockRejectedValue(jsonError),
    };
    global.fetch.mockResolvedValueOnce(res);
    await expect(call()).rejects.toBe(jsonError);
    expect(res.json).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });
});

describe('optional Web eID session', () => {
  test.each([undefined, null, ''])(
    'omits sessionId when it is %p',
    async (sessionId) => {
      setSearch('?state=abc');
      global.fetch.mockResolvedValue(response({ accepted: true }));
      expect(await sendWebEidAuthToken('token', sessionId)).toEqual({
        accepted: true,
      });
      expect(global.fetch).toHaveBeenCalledWith('idlogin/login?state=abc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"authToken":"token"}',
      });
    },
  );

  test('uses a question mark before sessionId when the browser query is empty', async () => {
    setSearch();
    global.fetch.mockResolvedValue(response({ accepted: true }));
    await sendWebEidAuthToken('token', 'session-1');
    expect(global.fetch).toHaveBeenCalledWith(
      'idlogin/login?sessionId=session-1',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"authToken":"token"}',
      },
    );
  });

  test('uses a clean URL without a session or browser query', async () => {
    setSearch();
    global.fetch.mockResolvedValue(response({ accepted: true }));
    await sendWebEidAuthToken('token');
    expect(global.fetch).toHaveBeenCalledWith('idlogin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"authToken":"token"}',
    });
  });
});
