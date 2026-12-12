export const COUNTRIES = [
  { name: 'Estonia', dialCode: '+372' },
  { name: 'Latvia', dialCode: '+371' },
  { name: 'Lithuania', dialCode: '+370' },
];

export function AuthStatus({ phase, status, code }) {
  return (
    <>
      {phase === 'waiting' && code && (
        <div className="verification" role="status">
          <span className="verification-label">VERIFICATION CODE</span>
          <strong className="verification-code">{code}</strong>
          <p>
            Check that this code matches the one on your phone before entering
            your PIN1.
          </p>
        </div>
      )}
      {status && (
        <p
          className={`auth-status${phase === 'error' ? ' error' : ''}`}
          role={phase === 'error' ? 'alert' : 'status'}
        >
          {status}
        </p>
      )}
      {phase === 'starting' && (
        <p className="auth-status" role="status">
          Starting authentication…
        </p>
      )}
    </>
  );
}

export function AuthActions({
  phase,
  onCancel,
  onReturn,
  onContinue,
  hasReturn,
}) {
  const busy = phase === 'starting' || phase === 'waiting';
  return (
    <div className="actions">
      {busy && onCancel ? (
        <button className="secondary-button" type="button" onClick={onCancel}>
          Cancel authentication
        </button>
      ) : (
        <button
          className="primary-button"
          type={onContinue ? 'button' : 'submit'}
          onClick={onContinue}
          disabled={busy || phase === 'complete'}
        >
          {busy
            ? 'Waiting for ID-card…'
            : phase === 'complete'
              ? 'Signed in'
              : 'Continue'}
          {!busy && phase !== 'complete' && (
            <span className="button-arrow" aria-hidden="true">
              →
            </span>
          )}
        </button>
      )}
      {hasReturn && (
        <button className="return-button" type="button" onClick={onReturn}>
          ← Return to service
        </button>
      )}
    </div>
  );
}

export default function PhoneAuthForm({
  method,
  country,
  setCountry,
  personalCode,
  setPersonalCode,
  phoneNumber,
  setPhoneNumber,
  code,
  status,
  phase,
  onContinue,
  onCancel,
  onReturn,
  hasReturn,
}) {
  const mobile = method === 'Mobile-ID';
  const prefix = mobile ? 'mobile' : 'smart';
  const busy = ['starting', 'waiting', 'complete'].includes(phase);
  const submit = (event) => {
    event.preventDefault();
    if (busy) return;
    // Read the submitted fields directly, including browser autofill.
    const values = new FormData(event.currentTarget);
    const submitted = {
      personalCode: values.get('personalCode').trim(),
      country: mobile
        ? COUNTRIES.find((item) => item.dialCode === values.get('countryCode'))
            ?.name || country
        : values.get('country'),
      countryCode: values.get('countryCode'),
      phoneNumber: values.get('phoneNumber')?.trim(),
    };
    setPersonalCode(submitted.personalCode);
    setCountry(submitted.country);
    if (mobile) setPhoneNumber(submitted.phoneNumber);
    onContinue(submitted);
  };
  return (
    <>
      <h3>Sign in with {method}</h3>
      <p className="method-description">
        {mobile
          ? 'Use the phone number linked to your Mobile-ID.'
          : 'Use your personal code and confirm in the Smart-ID app.'}
      </p>
      <AuthStatus phase={phase} status={status} code={code} />
      <form className="auth-form" onSubmit={submit}>
        {!mobile && (
          <div className="field">
            <label htmlFor={`${prefix}-country`}>Country</label>
            <select
              id={`${prefix}-country`}
              name="country"
              value={country}
              onChange={(event) => setCountry(event.target.value)}
              disabled={busy}
            >
              {COUNTRIES.map((item) => (
                <option key={item.name}>{item.name}</option>
              ))}
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor={`${prefix}-personal-code`}>Personal code</label>
          <input
            id={`${prefix}-personal-code`}
            name="personalCode"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Enter your personal code"
            value={personalCode}
            onChange={(event) => setPersonalCode(event.target.value)}
            required
            pattern=".*\S.*"
            disabled={busy}
            aria-describedby={`${prefix}-code-hint`}
          />
          <span id={`${prefix}-code-hint`} className="field-hint">
            Your national identification number.
          </span>
        </div>
        {mobile && (
          <div className="field">
            <label htmlFor="mobile-phone">Phone number</label>
            <div className="phone-inputs">
              <select
                name="countryCode"
                aria-label="Phone country code"
                value={
                  COUNTRIES.find((item) => item.name === country)?.dialCode ||
                  '+372'
                }
                onChange={(event) =>
                  setCountry(
                    COUNTRIES.find(
                      (item) => item.dialCode === event.target.value,
                    ).name,
                  )
                }
                disabled={busy}
                autoComplete="tel-country-code"
              >
                {COUNTRIES.map((item) => (
                  <option key={item.name} value={item.dialCode}>
                    {item.dialCode}{' '}
                    {item.name === 'Estonia'
                      ? 'EE'
                      : item.name === 'Latvia'
                        ? 'LV'
                        : 'LT'}
                  </option>
                ))}
              </select>
              <input
                id="mobile-phone"
                name="phoneNumber"
                type="tel"
                autoComplete="tel-national"
                placeholder="Phone number"
                value={phoneNumber}
                onChange={(event) => setPhoneNumber(event.target.value)}
                required
                pattern=".*\S.*"
                disabled={busy}
              />
            </div>
          </div>
        )}
        <AuthActions
          phase={phase}
          onCancel={onCancel}
          onReturn={onReturn}
          hasReturn={hasReturn}
        />
      </form>
    </>
  );
}
