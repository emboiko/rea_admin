'use client';

import Typography from '@mui/material/Typography';
import { formatCents } from '@/shared/money';
import { useReceipt } from '@/client/state/useReceipt';
import { ErrorAlert, LoadingState, PageMain } from '@/components/layout/PageFrame';

export const ReceiptPage = ({ receiptSecret }) => {
  const { receipt, isLoading, errorMessage } = useReceipt(receiptSecret);

  const renderReceipt = () => {
    if (isLoading) {
      return <LoadingState label="Checking the payment" />;
    }
    if (!receipt) {
      return null;
    }
    let address = 'your house';
    if (receipt.household) {
      address = receipt.household.mailingAddress;
    }
    if (receipt.status === 'pending') {
      return <Typography>The payment for {address} is still being confirmed. A bank payment can take a few business days. You do not need to pay again.</Typography>;
    }
    if (receipt.status === 'failed') {
      return (
        <Typography>
          The payment for {address} was not applied. {receipt.failureReason}
        </Typography>
      );
    }
    let extra = null;
    if (receipt.unappliedCents > 0) {
      extra = (
        <Typography>
          {formatCents(receipt.unappliedCents)} of that was more than the house owed. The board can see it and can refund it.
        </Typography>
      );
    }
    return (
      <>
        <Typography variant="h4" component="h1">
          Payment received
        </Typography>
        <Typography>
          {formatCents(receipt.amountCents)} was recorded for {address}.
        </Typography>
        {extra}
        {receipt.refundedCents + receipt.disputedCents > 0 ? (
          <Typography>Some or all of this payment has since been returned. Open your statement to see what is owed now.</Typography>
        ) : null}
      </>
    );
  };

  return (
    <PageMain>
      <ErrorAlert message={errorMessage} />
      {renderReceipt()}
    </PageMain>
  );
};
