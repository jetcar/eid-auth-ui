import { appendOidcParamsToUrl, getOidcParams } from './oidcParams';

const setSearch = (search = '') => {
  window.history.replaceState({}, '', `/${search}`);
};

afterEach(() => setSearch());

describe('getOidcParams', () => {
  test('returns an empty object for an empty query', () => {
    setSearch();
    expect(getOidcParams()).toEqual({});
  });

  test('decodes names and values, including plus as a space', () => {
    setSearch(
      '?redirect_uri=https%3A%2F%2Fclient.example%2Fcb%3Fx%3D1&state=a+b%26c&empty=',
    );
    expect(getOidcParams()).toEqual({
      redirect_uri: 'https://client.example/cb?x=1',
      state: 'a b&c',
      empty: '',
    });
  });

  test('keeps the last value when a key occurs more than once', () => {
    setSearch('?state=first&nonce=n1&state=second&nonce=n2');
    expect(getOidcParams()).toEqual({ state: 'second', nonce: 'n2' });
  });
});

describe('appendOidcParamsToUrl', () => {
  test('adds query parameters to a URL without a query', () => {
    setSearch('?state=a+b%26c&redirect_uri=https%3A%2F%2Fclient.example%2Fcb');
    expect(appendOidcParamsToUrl('idlogin/challenge')).toBe(
      'idlogin/challenge?state=a+b%26c&redirect_uri=https%3A%2F%2Fclient.example%2Fcb',
    );
  });

  test('uses an ampersand and preserves existing parameters and duplicates', () => {
    setSearch('?state=first&state=second&nonce=n%2B1');
    expect(appendOidcParamsToUrl('mobileid/check?sessionId=s-1')).toBe(
      'mobileid/check?sessionId=s-1&state=first&state=second&nonce=n%2B1',
    );
  });

  test('does not add a separator when the browser query is empty', () => {
    setSearch();
    expect(appendOidcParamsToUrl('idlogin/challenge')).toBe(
      'idlogin/challenge',
    );
    expect(appendOidcParamsToUrl('smartid/check?sessionId=s-1')).toBe(
      'smartid/check?sessionId=s-1',
    );
  });
});
