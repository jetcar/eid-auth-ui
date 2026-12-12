import IdCardTab from '../controls/IdCardTab';
import { useIdCard } from '../hooks/useIdCard';
export default function IdCardContainer({ returnUri, onAuthComplete }) {
  const idCard = useIdCard();
  return (
    <IdCardTab
      phase={idCard.phase}
      error={idCard.error}
      hasReturn={Boolean(returnUri)}
      handleIdCardReturn={() => idCard.handleReturn(returnUri)}
      handleWebEidLogin={() => idCard.handleWebEidLogin(onAuthComplete)}
    />
  );
}
