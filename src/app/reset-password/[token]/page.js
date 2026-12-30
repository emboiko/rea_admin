import { ResetPasswordPage } from '@/components/auth/ResetPasswordPage';

const Page = async ({ params }) => {
  const { token } = await params;
  return <ResetPasswordPage token={token} />;
};

export default Page;
