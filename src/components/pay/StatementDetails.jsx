'use client';

import { useState } from 'react';
import { CHECK_ADDRESS, CHECK_PAYEE } from '@/shared/association';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js/pure';
import { duesLine } from '@/shared/duesLabel';
import { formatCents } from '@/shared/money';
import { ButtonRow, ErrorAlert, FormStack } from '@/components/layout/PageFrame';

const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '';

// An ad blocker or a bad connection can stop Stripe's script, and the payer has to be told.
const openStripe = async () => {
  try {
    return await loadStripe(publishableKey);
  } catch {
    return null;
  }
};

const CheckoutPanel = styled('div')(({ theme }) => ({
  width: '100%',
  maxWidth: 560,
  marginTop: theme.spacing(1),
}));

const methodLabel = (method) => {
  if (method === 'stripe') {
    return 'online';
  }
  if (method === 'other') {
    return 'other';
  }
  return `by ${method}`;
};

const formatWhen = (iso) => {
  if (!iso) {
    return 'Date not recorded';
  }
  return new Date(iso).toLocaleDateString();
};

export const StatementDetails = ({ statement, onPay, isPaying }) => {
  const [clientSecret, setClientSecret] = useState('');

  const [customAmount, setCustomAmount] = useState('');
  const [isChoosingAmount, setIsChoosingAmount] = useState(false);

  const [stripe, setStripe] = useState(null);
  const [isOpening, setIsOpening] = useState(false);
  const [loadError, setLoadError] = useState('');
  const isBusy = isPaying || isOpening;

  const takesOnlinePayments = statement.takesOnlinePayments && Boolean(publishableKey);

  const handlePay = async (amount) => {
    setLoadError('');
    setIsOpening(true);
    const loadedStripe = await openStripe();
    if (!loadedStripe) {
      setLoadError('The payment form could not load, so nothing was charged. Turn off any ad blocker for this page and try again, or pay by check.');
      setIsOpening(false);
      return;
    }
    setStripe(loadedStripe);
    const result = await onPay(amount);
    if (result && result.clientSecret) {
      setClientSecret(result.clientSecret);
    }
    setIsOpening(false);
  };

  const renderFees = () => {
    if (statement.openFees.length === 0) {
      return <Typography>Nothing is due right now.</Typography>;
    }
    return (
      <ul>
        {statement.openFees.map((fee) => (
          <li key={fee.id}>
            {duesLine(fee.year, fee.description)}: {formatCents(fee.remainingCents)} remaining
          </li>
        ))}
      </ul>
    );
  };

  const renderPay = () => {
    if (statement.openFees.length === 0) {
      return null;
    }
    if (statement.clearingCents > 0) {
      return (
        <Typography>
          A payment of {formatCents(statement.clearingCents)} is still clearing. You do not need to pay again.
        </Typography>
      );
    }
    if (!takesOnlinePayments) {
      return null;
    }
    if (clientSecret) {
      return null;
    }
    return (
      <>
        <Button variant="contained" onClick={() => handlePay()} disabled={isBusy}>
          Pay {formatCents(statement.totalOwedCents)}
        </Button>
        <Button onClick={() => setIsChoosingAmount(true)} disabled={isBusy || isChoosingAmount}>
          Pay a different amount
        </Button>
      </>
    );
  };

  const renderCustomAmount = () => {
    if (!isChoosingAmount || clientSecret || statement.openFees.length === 0) {
      return null;
    }
    return (
      <FormStack
        onSubmit={(event) => {
          event.preventDefault();
          handlePay(customAmount);
        }}
      >
        <TextField
          label="Amount to pay now"
          helperText={`Up to ${formatCents(statement.totalOwedCents)}. It goes toward the oldest year first.`}
          value={customAmount}
          onChange={(event) => setCustomAmount(event.target.value)}
          placeholder="50.00"
          autoComplete="off"
          required
        />
        <Button type="submit" variant="contained" disabled={isBusy}>
          Pay this amount
        </Button>
      </FormStack>
    );
  };

  const renderHowToPay = () => {
    if (statement.openFees.length === 0) {
      return null;
    }
    const takesBank = statement.paymentMethods.includes('us_bank_account');
    if (!takesOnlinePayments) {
      return (
        <>
          <Typography variant="h6" component="h2">
            How to pay
          </Typography>
          <Typography>
            Mail a check made out to {CHECK_PAYEE} to {CHECK_ADDRESS}. Write {statement.household.mailingAddress} on it. The board records it here when it arrives.
          </Typography>
        </>
      );
    }
    return (
      <Typography color="text.secondary">
        {takesBank ? 'A payment from your bank account takes about 4 business days to clear. ' : ''}
        To pay by check, make it out to {CHECK_PAYEE} and mail it to {CHECK_ADDRESS}. Write {statement.household.mailingAddress} on it.
      </Typography>
    );
  };

  const renderCheckout = () => {
    if (!clientSecret || !stripe) {
      return null;
    }
    return (
      <CheckoutPanel>
        <EmbeddedCheckoutProvider stripe={stripe} options={{ clientSecret }}>
          <EmbeddedCheckout />
        </EmbeddedCheckoutProvider>
      </CheckoutPanel>
    );
  };

  const renderPayments = () => {
    if (statement.payments.length === 0) {
      return <Typography>No payments recorded yet.</Typography>;
    }
    return (
      <ul>
        {statement.payments.map((payment) => (
          <li key={payment.id}>
            {formatWhen(payment.paidAt)} — {formatCents(payment.amountCents)} {methodLabel(payment.method)}
            {payment.refundedCents + payment.disputedCents > 0
              ? ` (${formatCents(Math.min(payment.refundedCents + payment.disputedCents, payment.amountCents))} returned)`
              : ''}
          </li>
        ))}
      </ul>
    );
  };

  return (
    <>
      <Typography variant="h4" component="h1">
        {statement.household.mailingAddress}
      </Typography>
      <Typography>{statement.household.occupantName}</Typography>
      <Typography variant="h5">Total due {formatCents(statement.totalOwedCents)}</Typography>
      <Typography>
        Every open fee is listed below. Payments go toward the oldest year first.
      </Typography>
      {renderFees()}
      <ErrorAlert message={loadError} />
      <ButtonRow>{renderPay()}</ButtonRow>
      {renderCustomAmount()}
      {renderCheckout()}
      {renderHowToPay()}
      <Typography variant="h6" component="h2">
        Payment history
      </Typography>
      {renderPayments()}
    </>
  );
};
