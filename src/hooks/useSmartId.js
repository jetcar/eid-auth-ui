import { startSmartId, checkSmartId } from '../api';
import { useAuthPolling } from './useAuthPolling';

export const useSmartId = () =>
  useAuthPolling({
    start: startSmartId,
    check: checkSmartId,
    name: 'SmartId',
    makeParams: (params) => ({
      country: params.country,
      personalCode: params.personalCode,
    }),
  });
