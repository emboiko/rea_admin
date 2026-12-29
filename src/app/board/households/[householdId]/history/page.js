import { HouseholdHistoryPage } from '@/components/board/HouseholdHistoryPage';

const Page = async ({ params }) => {
  const { householdId } = await params;
  return <HouseholdHistoryPage householdId={householdId} />;
};

export default Page;
