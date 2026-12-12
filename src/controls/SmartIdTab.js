import PhoneAuthForm from './PhoneAuthForm';
export default function SmartIdTab(p) {
  return (
    <PhoneAuthForm
      method="Smart-ID"
      country={p.smartCountry}
      setCountry={p.setSmartCountry}
      personalCode={p.smartPersonalCode}
      setPersonalCode={p.setSmartPersonalCode}
      code={p.smartCode}
      status={p.smartStatus}
      phase={p.phase}
      onContinue={p.handleSmartContinue}
      onCancel={p.handleSmartCancel}
      onReturn={p.handleSmartReturn}
      hasReturn={p.hasReturn}
    />
  );
}
