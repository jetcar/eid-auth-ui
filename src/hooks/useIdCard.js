import { useEffect, useRef, useState } from 'react';
import * as webeid from '@web-eid/web-eid-library/web-eid';
import { getWebEidChallenge, sendWebEidAuthToken } from '../api';

export const useIdCard = () => {
  const [phase, setPhase] = useState('idle');
  const [error, setError] = useState('');
  const requestIdRef = useRef(0);
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
      inFlightRef.current = false;
    };
  }, []);

  const handleWebEidLogin = async (onComplete, onError) => {
    if (inFlightRef.current || !mountedRef.current) return;
    inFlightRef.current = true;
    const requestId = ++requestIdRef.current;
    const isCurrent = () =>
      mountedRef.current && requestIdRef.current === requestId;
    setError('');
    setPhase('starting');

    try {
      const lang = navigator.language.slice(0, 2);
      const { nonce, sessionId } = await getWebEidChallenge();
      if (!isCurrent()) return;
      setPhase('waiting');
      const authToken = await webeid.authenticate(nonce, { lang });
      if (!isCurrent()) return;
      const result = await sendWebEidAuthToken(authToken, sessionId);
      if (!isCurrent()) return;
      if (result?.redirectUrl) {
        setPhase('complete');
        if (onComplete) onComplete(result.redirectUrl);
        else window.location.href = result.redirectUrl;
      } else {
        const message = result?.error || 'Web eID login failed';
        setError(message);
        setPhase('error');
        if (onError) onError(message);
      }
    } catch (caught) {
      if (!isCurrent()) return;
      const message = caught?.message || 'Web eID authentication failed';
      setError(message);
      setPhase('error');
      if (onError) onError(message);
    } finally {
      if (isCurrent()) inFlightRef.current = false;
    }
  };

  const handleReturn = (returnUri) => {
    requestIdRef.current += 1;
    inFlightRef.current = false;
    setPhase('idle');
    setError('');
    if (returnUri) window.location.href = returnUri;
  };

  return { phase, error, handleWebEidLogin, handleReturn };
};
