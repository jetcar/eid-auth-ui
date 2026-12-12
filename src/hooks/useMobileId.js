import { startMobileId, checkMobileId } from '../api';
import { useAuthPolling } from './useAuthPolling';

export const useMobileId = () =>
  useAuthPolling({
    start: startMobileId,
    check: checkMobileId,
    name: 'MobileId',
    makeParams: (params) => ({
      personalCode: params.personalCode,
      phoneNumber: params.phoneNumber,
      countryCode: params.countryCode,
    }),
  });
