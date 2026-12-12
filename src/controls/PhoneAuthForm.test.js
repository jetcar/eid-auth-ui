import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import PhoneAuthForm, { AuthActions } from './PhoneAuthForm';

function Form({
  method = 'Mobile-ID',
  phase = 'idle',
  status = '',
  code = '',
  onContinue = jest.fn(),
  onCancel,
  onReturn,
  hasReturn = false,
}) {
  const [country, setCountry] = useState('Estonia');
  const [personalCode, setPersonalCode] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  return (
    <PhoneAuthForm
      method={method}
      country={country}
      setCountry={setCountry}
      personalCode={personalCode}
      setPersonalCode={setPersonalCode}
      phoneNumber={phoneNumber}
      setPhoneNumber={setPhoneNumber}
      phase={phase}
      status={status}
      code={code}
      onContinue={onContinue}
      onCancel={onCancel}
      onReturn={onReturn}
      hasReturn={hasReturn}
    />
  );
}

test('requires a personal code and phone number for Mobile-ID', () => {
  const onContinue = jest.fn();
  render(<Form onContinue={onContinue} />);
  const personalCode = screen.getByLabelText('Personal code');
  const phone = screen.getByLabelText('Phone number');
  expect(personalCode).toBeRequired();
  expect(phone).toBeRequired();
  expect(personalCode.checkValidity()).toBe(false);
  expect(phone.checkValidity()).toBe(false);
  fireEvent.change(personalCode, { target: { value: '   ' } });
  fireEvent.change(phone, { target: { value: '   ' } });
  expect(personalCode.checkValidity()).toBe(false);
  expect(phone.checkValidity()).toBe(false);
  fireEvent.change(personalCode, { target: { value: '60001019906' } });
  fireEvent.change(phone, { target: { value: '55512345' } });
  expect(personalCode.checkValidity()).toBe(true);
  expect(phone.checkValidity()).toBe(true);
  expect(onContinue).not.toHaveBeenCalled();
});

test('phone choices show the correct country and dial code for all supported countries', () => {
  render(<Form />);
  const country = screen.getByLabelText('Phone country code');
  expect(country).toHaveValue('+372');
  expect(
    [...country.options].map((option) => [
      option.value,
      option.textContent.trim(),
    ]),
  ).toEqual([
    ['+372', '+372 EE'],
    ['+371', '+371 LV'],
    ['+370', '+370 LT'],
  ]);
  expect(screen.getByLabelText('Personal code')).toHaveAttribute(
    'inputmode',
    'numeric',
  );
  expect(screen.getByLabelText('Phone number')).toHaveAttribute('type', 'tel');
  expect(screen.getByLabelText('Phone number')).toHaveAttribute(
    'autocomplete',
    'tel-national',
  );
});

test('Mobile-ID sends the country matching the selected dial code and trimmed autofill', () => {
  const onContinue = jest.fn();
  render(<Form onContinue={onContinue} />);
  fireEvent.change(screen.getByLabelText('Phone country code'), {
    target: { value: '+370' },
  });
  screen.getByLabelText('Personal code').value = ' 60001019906 ';
  screen.getByLabelText('Phone number').value = ' 55512345 ';
  fireEvent.submit(
    screen.getByRole('button', { name: 'Continue' }).closest('form'),
  );
  expect(onContinue).toHaveBeenCalledWith({
    personalCode: '60001019906',
    country: 'Lithuania',
    countryCode: '+370',
    phoneNumber: '55512345',
  });
  expect(screen.getByLabelText('Personal code')).toHaveValue('60001019906');
  expect(screen.getByLabelText('Phone number')).toHaveValue('55512345');
});

test('Smart-ID submits the selected country and a trimmed personal code', () => {
  const onContinue = jest.fn();
  render(<Form method="Smart-ID" onContinue={onContinue} />);
  fireEvent.change(screen.getByLabelText('Country'), {
    target: { value: 'Latvia' },
  });
  screen.getByLabelText('Personal code').value = ' 60001019906 ';
  fireEvent.submit(
    screen.getByRole('button', { name: 'Continue' }).closest('form'),
  );
  expect(onContinue).toHaveBeenCalledWith(
    expect.objectContaining({
      personalCode: '60001019906',
      country: 'Latvia',
    }),
  );
  expect(screen.queryByLabelText('Phone number')).not.toBeInTheDocument();
});

test('Smart-ID requires a valid personal code and offers all supported countries', () => {
  render(<Form method="Smart-ID" />);
  const code = screen.getByLabelText('Personal code');
  const country = screen.getByLabelText('Country');
  expect(code).toBeRequired();
  expect(code.checkValidity()).toBe(false);
  fireEvent.change(code, { target: { value: '   ' } });
  expect(code.checkValidity()).toBe(false);
  fireEvent.change(code, { target: { value: '60001019906' } });
  expect(code.checkValidity()).toBe(true);
  expect([...country.options].map((option) => option.value)).toEqual([
    'Estonia',
    'Latvia',
    'Lithuania',
  ]);
  expect(screen.queryByLabelText('Phone country code')).not.toBeInTheDocument();
});

test('shows progress, cancellation, errors, completion and service return controls', () => {
  const onCancel = jest.fn();
  const onReturn = jest.fn();
  const onContinue = jest.fn();
  const props = { onCancel, onReturn, onContinue, hasReturn: true };
  const view = render(<Form {...props} phase="starting" />);
  expect(screen.getByText('Starting authentication…')).toHaveAttribute(
    'role',
    'status',
  );
  expect(screen.getByLabelText('Personal code')).toBeDisabled();
  fireEvent.click(
    screen.getByRole('button', { name: 'Cancel authentication' }),
  );
  expect(onCancel).toHaveBeenCalledTimes(1);

  view.rerender(
    <Form
      {...props}
      phase="waiting"
      code="1234"
      status="Waiting for authentication..."
    />,
  );
  expect(screen.getByText('1234')).toBeInTheDocument();
  expect(screen.getByText('Waiting for authentication...')).toHaveAttribute(
    'role',
    'status',
  );
  fireEvent.submit(
    screen
      .getByRole('button', { name: 'Cancel authentication' })
      .closest('form'),
  );
  expect(onContinue).not.toHaveBeenCalled();

  view.rerender(<Form {...props} phase="error" status="Account not found" />);
  expect(screen.getByRole('alert')).toHaveTextContent('Account not found');
  expect(screen.getByLabelText('Personal code')).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: /Return to service/ }));
  expect(onReturn).toHaveBeenCalledTimes(1);

  view.rerender(
    <Form {...props} phase="complete" status="Authentication complete!" />,
  );
  expect(screen.getByRole('button', { name: 'Signed in' })).toBeDisabled();
  expect(screen.getByLabelText('Personal code')).toBeDisabled();
  fireEvent.submit(
    screen.getByRole('button', { name: 'Signed in' }).closest('form'),
  );
  expect(onContinue).not.toHaveBeenCalled();
});

test.each(['starting', 'waiting', 'complete'])(
  'Mobile-ID disables every credential input during %s',
  (phase) => {
    render(<Form phase={phase} onCancel={jest.fn()} />);
    expect(screen.getByLabelText('Personal code')).toBeDisabled();
    expect(screen.getByLabelText('Phone number')).toBeDisabled();
    expect(screen.getByLabelText('Phone country code')).toBeDisabled();
  },
);

test.each(['starting', 'waiting', 'complete'])(
  'Smart-ID disables every credential input during %s',
  (phase) => {
    render(<Form method="Smart-ID" phase={phase} onCancel={jest.fn()} />);
    expect(screen.getByLabelText('Personal code')).toBeDisabled();
    expect(screen.getByLabelText('Country')).toBeDisabled();
  },
);

test('verification code only appears while waiting and a return button needs a return URL', () => {
  const view = render(<Form phase="idle" code="1234" />);
  expect(screen.queryByText('1234')).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: /Return to service/ }),
  ).not.toBeInTheDocument();
  view.rerender(<Form phase="waiting" code="" onCancel={jest.fn()} />);
  expect(screen.queryByText('VERIFICATION CODE')).not.toBeInTheDocument();
  view.rerender(<Form phase="waiting" code="1234" onCancel={jest.fn()} />);
  expect(screen.getByText('1234')).toBeInTheDocument();
  expect(screen.getByText('VERIFICATION CODE')).toBeInTheDocument();
  view.rerender(<Form phase="complete" code="1234" />);
  expect(screen.queryByText('1234')).not.toBeInTheDocument();
});

test('form submission prevents native navigation and return is a non-submit action', () => {
  const onContinue = jest.fn();
  const onReturn = jest.fn();
  render(<Form onContinue={onContinue} onReturn={onReturn} hasReturn />);
  fireEvent.change(screen.getByLabelText('Personal code'), {
    target: { value: '60001019906' },
  });
  fireEvent.change(screen.getByLabelText('Phone number'), {
    target: { value: '55512345' },
  });
  const event = new Event('submit', { bubbles: true, cancelable: true });
  act(() =>
    screen
      .getByRole('button', { name: 'Continue' })
      .closest('form')
      .dispatchEvent(event),
  );
  expect(event.defaultPrevented).toBe(true);
  expect(onContinue).toHaveBeenCalledTimes(1);
  expect(
    screen.getByRole('button', { name: /Return to service/ }),
  ).toHaveAttribute('type', 'button');
  fireEvent.click(screen.getByRole('button', { name: /Return to service/ }));
  expect(onReturn).toHaveBeenCalledTimes(1);
  expect(onContinue).toHaveBeenCalledTimes(1);
});

test.each(['Mobile-ID', 'Smart-ID'])(
  '%s starts without progress and describes the personal code accessibly',
  (method) => {
    render(<Form method={method} />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Personal code')).toHaveAccessibleDescription(
      'Your national identification number.',
    );
    expect(
      screen.getByText(
        method === 'Mobile-ID'
          ? 'Use the phone number linked to your Mobile-ID.'
          : 'Use your personal code and confirm in the Smart-ID app.',
      ),
    ).toBeInTheDocument();
  },
);

test.each(['Mobile-ID', 'Smart-ID'])(
  '%s retains a browser-autofilled country after submission',
  (method) => {
    const onContinue = jest.fn();
    render(<Form method={method} onContinue={onContinue} />);
    const mobile = method === 'Mobile-ID';
    const country = screen.getByLabelText(
      mobile ? 'Phone country code' : 'Country',
    );
    country.value = mobile ? '+371' : 'Latvia';
    screen.getByLabelText('Personal code').value = '123';
    if (mobile) screen.getByLabelText('Phone number').value = '55512345';
    fireEvent.submit(
      screen.getByRole('button', { name: 'Continue' }).closest('form'),
    );
    expect(onContinue).toHaveBeenCalledWith(
      expect.objectContaining({ country: 'Latvia' }),
    );
    expect(country).toHaveValue(mobile ? '+371' : 'Latvia');
  },
);

test('ID-card waiting action explains that the user should wait and cannot submit', () => {
  const onContinue = jest.fn();
  render(<AuthActions phase="waiting" onContinue={onContinue} />);
  const button = screen.getByRole('button', { name: 'Waiting for ID-card…' });
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute('type', 'button');
  fireEvent.click(button);
  expect(onContinue).not.toHaveBeenCalled();
});
