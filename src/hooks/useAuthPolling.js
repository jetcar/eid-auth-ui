import { useEffect, useRef, useState } from 'react';

export const useAuthPolling = ({ start, check, makeParams, name }) => {
  const [phase, setPhase] = useState('idle');
  const timerRef = useRef(null);
  const activeRef = useRef(false);
  const pollInFlightRef = useRef(null);
  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);

  const isCurrent = (requestId) =>
    mountedRef.current &&
    activeRef.current &&
    requestIdRef.current === requestId;

  const stopPolling = () => {
    requestIdRef.current += 1;
    activeRef.current = false;
    pollInFlightRef.current = null;
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (mountedRef.current) setPhase('idle');
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopPolling();
    };
  }, []);

  const poll = async (sessionId, setStatus, onComplete, requestId) => {
    if (!isCurrent(requestId) || pollInFlightRef.current === requestId) return;
    pollInFlightRef.current = requestId;
    try {
      const data = await check(sessionId);
      if (!isCurrent(requestId)) return;
      if (data.error) {
        setStatus(`Error: ${data.error}`);
        activeRef.current = false;
        setPhase('error');
      } else if (data.complete) {
        setStatus('Authentication complete!');
        activeRef.current = false;
        setPhase('complete');
        if (onComplete) onComplete(data.redirectUrl);
      } else {
        setStatus('Waiting for authentication...');
        timerRef.current = setTimeout(
          () => poll(sessionId, setStatus, onComplete, requestId),
          4000,
        );
      }
    } catch {
      if (!isCurrent(requestId)) return;
      setStatus('Error checking status');
      timerRef.current = setTimeout(
        () => poll(sessionId, setStatus, onComplete, requestId),
        4000,
      );
    } finally {
      if (pollInFlightRef.current === requestId) pollInFlightRef.current = null;
    }
  };

  const handleContinue = async (
    params,
    setSessionId,
    setCode,
    setStatus,
    onComplete,
  ) => {
    stopPolling();
    const requestId = requestIdRef.current;
    setPhase('starting');
    setStatus('');
    setCode('');
    try {
      const data = await start(makeParams(params));
      if (!mountedRef.current || requestIdRef.current !== requestId) return;
      if (data?.error) {
        setStatus(`Error: ${data.error}`);
        setPhase('error');
      } else if (data?.sessionId) {
        setSessionId(data.sessionId);
        setCode(data.code);
        setStatus('');
        activeRef.current = true;
        setPhase('waiting');
        poll(data.sessionId, setStatus, onComplete, requestId);
      } else {
        setStatus(`Failed to start ${name} authentication.`);
        setPhase('error');
      }
    } catch {
      if (!mountedRef.current || requestIdRef.current !== requestId) return;
      setStatus('Error contacting backend');
      setPhase('error');
    }
  };

  const handleCancel = (setStatus, setCode) => {
    stopPolling();
    setStatus('Authentication cancelled');
    setCode('');
  };

  const handleReturn = (returnUri, resetState) => {
    stopPolling();
    if (returnUri) window.location.href = returnUri;
    else if (resetState) resetState();
  };

  return { phase, handleContinue, handleCancel, handleReturn, stopPolling };
};
