import { useEffect, useRef } from 'react';
import { startMobileId, checkMobileId } from '../api';

export const useMobileId = () => {
  const pollingRef = useRef(null);
  const pollingActiveRef = useRef(false);
  const pollInFlightRef = useRef(null);
  const requestIdRef = useRef(0);

  const isCurrent = (requestId) => pollingActiveRef.current && requestIdRef.current === requestId;

  const scheduleNextPoll = (sessionId, setStatus, onComplete, requestId) => {
    if (!isCurrent(requestId)) return;
    pollingRef.current = setTimeout(() => doPoll(sessionId, setStatus, onComplete, requestId), 4000);
  };

  const doPoll = async (sessionId, setStatus, onComplete, requestId) => {
    if (!isCurrent(requestId) || pollInFlightRef.current === requestId) return;
    pollInFlightRef.current = requestId;
    try {
      const checkData = await checkMobileId(sessionId);
      if (!isCurrent(requestId)) return;
      if (checkData.error) {
        setStatus(`Error: ${checkData.error}`);
        pollingActiveRef.current = false;
        return;
      }
      if (checkData.complete) {
        setStatus('Authentication complete!');
        pollingActiveRef.current = false;
        if (onComplete) {
          onComplete(checkData.redirectUrl);
        }
      } else {
        setStatus('Waiting for authentication...');
        scheduleNextPoll(sessionId, setStatus, onComplete, requestId);
      }
    } catch {
      if (!isCurrent(requestId)) return;
      setStatus('Error checking status');
      scheduleNextPoll(sessionId, setStatus, onComplete, requestId);
    } finally {
      if (pollInFlightRef.current === requestId) pollInFlightRef.current = null;
    }
  };

  const startPolling = (sessionId, setStatus, onComplete, requestId) => {
    pollingActiveRef.current = true;
    doPoll(sessionId, setStatus, onComplete, requestId);
  };

  const stopPolling = () => {
    requestIdRef.current += 1;
    pollingActiveRef.current = false;
    pollInFlightRef.current = null;
    if (pollingRef.current) {
      clearTimeout(pollingRef.current);
      pollingRef.current = null;
    }
  };

  useEffect(() => () => stopPolling(), []);

  const handleContinue = async (params, setSessionId, setCode, setStatus, onComplete) => {
    stopPolling();
    const requestId = requestIdRef.current;
    try {
      const data = await startMobileId({
        personalCode: params.personalCode,
        phoneNumber: params.phoneNumber,
        countryCode: params.countryCode
      });
      if (requestIdRef.current !== requestId) return;
      if (data?.error) {
        setStatus(`Error: ${data.error}`);
        return;
      }
      if (data && data.sessionId) {
        setSessionId(data.sessionId);
        setCode(data.code);
        setStatus('');
        startPolling(data.sessionId, setStatus, onComplete, requestId);
      } else {
        setStatus('Failed to start MobileId authentication.');
      }
    } catch {
      if (requestIdRef.current !== requestId) return;
      setStatus('Error contacting backend');
    }
  };

  const handleCancel = (setStatus, setCode) => {
    stopPolling();
    setStatus('Authentication cancelled');
    setCode('');
  };

  const handleReturn = (returnUri, resetState) => {
    stopPolling();
    if (returnUri) {
      window.location.href = returnUri;
    } else {
      resetState();
    }
  };

  return {
    handleContinue,
    handleCancel,
    handleReturn,
    stopPolling
  };
};


