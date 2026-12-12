import PhoneAuthForm from './PhoneAuthForm';
export default function MobileIdTab(p) {
  return (
    <PhoneAuthForm
      method="Mobile-ID"
      country={p.mobileCountry}
      setCountry={p.setMobileCountry}
      personalCode={p.mobilePersonalCode}
      setPersonalCode={p.setMobilePersonalCode}
      phoneNumber={p.mobilePhoneNumber}
      setPhoneNumber={p.setMobilePhoneNumber}
      code={p.mobileCode}
      status={p.mobileStatus}
      phase={p.phase}
      onContinue={p.handleMobileContinue}
      onCancel={p.handleMobileCancel}
      onReturn={p.handleMobileReturn}
      hasReturn={p.hasReturn}
    />
  );
}
