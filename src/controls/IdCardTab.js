import { AuthActions, AuthStatus } from './PhoneAuthForm';
export default function IdCardTab({
  handleIdCardReturn,
  handleWebEidLogin,
  phase,
  error,
  hasReturn,
}) {
  return (
    <>
      <h3>Sign in with ID-card</h3>
      <p className="method-description">Keep your ID-card and PIN1 ready.</p>
      <ol className="setup-steps">
        <li>
          <span className="step-number">1</span>
          <div>
            <strong>Connect your card</strong>
            <small>Insert your ID-card into the card reader.</small>
          </div>
        </li>
        <li>
          <span className="step-number">2</span>
          <div>
            <strong>Confirm it’s you</strong>
            <small>Continue, then enter PIN1 in the Web eID window.</small>
          </div>
        </li>
      </ol>
      <AuthStatus phase={phase} status={error} />
      <AuthActions
        phase={phase}
        onReturn={handleIdCardReturn}
        onContinue={handleWebEidLogin}
        hasReturn={hasReturn}
      />
    </>
  );
}
