'use client';

import { useState } from 'react';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useAccount } from '@/client/state/useAccount';
import { useSession } from '@/client/state/SessionProvider';
import { ButtonRow, ConfirmDialog, ErrorAlert, LoadingState, PageMain } from '@/components/layout/PageFrame';
import { StatementDetails } from '@/components/pay/StatementDetails';

export const AccountPage = () => {
  const router = useRouter();
  const { user, isReady, refreshSession } = useSession();
  const { statement, isLoading, errorMessage, pay, removeHouse } = useAccount();
  const [isPaying, setIsPaying] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);

  const handlePay = async (amount) => {
    setIsPaying(true);
    const result = await pay(amount);
    setIsPaying(false);
    return result;
  };

  const handleRemove = async () => {
    setIsRemoving(true);
    const wasRemoved = await removeHouse();
    if (wasRemoved) {
      await refreshSession();
      router.push('/board');
      return;
    }
    setIsRemoving(false);
    setIsConfirming(false);
  };

  const renderRemoveHouse = () => {
    if (user.role === 'resident') {
      return null;
    }
    return (
      <>
        <Typography variant="h6" component="h2">
          Not your home?
        </Typography>
        <ButtonRow>
          <Button variant="outlined" color="warning" onClick={() => setIsConfirming(true)}>
            Remove this house from my login
          </Button>
        </ButtonRow>
        <ConfirmDialog
          open={isConfirming}
          title="Remove this house from your login?"
          body={`${statement.household.mailingAddress} will no longer be under Your dues. Its dues and payments do not change, and you can add a house again from its letter.`}
          confirmLabel="Remove house"
          isBusy={isRemoving}
          onConfirm={handleRemove}
          onCancel={() => setIsConfirming(false)}
        />
      </>
    );
  };

  const renderBody = () => {
    if (!isReady || isLoading) {
      return <LoadingState label="Loading your dues" />;
    }
    if (!user) {
      return (
        <Typography>
          <NextLink href="/login">Sign in</NextLink> to see the house linked to your login.
        </Typography>
      );
    }
    if (!statement) {
      return null;
    }
    return (
      <>
        <StatementDetails statement={statement} onPay={handlePay} isPaying={isPaying} />
        {renderRemoveHouse()}
      </>
    );
  };

  return (
    <PageMain>
      {user ? <ErrorAlert message={errorMessage} /> : null}
      {renderBody()}
    </PageMain>
  );
};
