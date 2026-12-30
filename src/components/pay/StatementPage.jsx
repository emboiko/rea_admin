'use client';

import { useState } from 'react';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import NextLink from 'next/link';
import { useSession } from '@/client/state/SessionProvider';
import { useStatement } from '@/client/state/useStatement';
import { ErrorAlert, FormStack, LoadingState, NoticeAlert, PageMain } from '@/components/layout/PageFrame';
import { StatementDetails } from '@/components/pay/StatementDetails';

export const StatementPage = ({ payToken }) => {
  const { user, refreshSession } = useSession();
  const { statement, isLoading, errorMessage, notice, openCode, linkToLogin, pay, claimAccount, setErrorMessage } = useStatement(payToken);
  const [payCode, setPayCode] = useState('');
  const [isOpening, setIsOpening] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordAgain, setPasswordAgain] = useState('');
  const [isPaying, setIsPaying] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handlePay = async (amount) => {
    setIsPaying(true);
    const result = await pay(amount);
    setIsPaying(false);
    return result;
  };

  const handleOpenCode = async (event) => {
    event.preventDefault();
    setIsOpening(true);
    await openCode(payCode);
    setIsOpening(false);
  };

  const renderCodeForm = () => {
    return (
      <FormStack onSubmit={handleOpenCode}>
        <Typography variant="h4" component="h1">
          See what you owe
        </Typography>
        <Typography>
          Type the code from your letter. It is three groups of four, like k7mp-q2n8-xrw4. Capitals and dashes do not matter.
        </Typography>
        <TextField label="Code from your letter" value={payCode} onChange={(event) => setPayCode(event.target.value)} autoComplete="off" required />
        <Button type="submit" variant="contained" disabled={isOpening}>
          See what I owe
        </Button>
        <Typography>
          If you made a login, you can <NextLink href="/login">sign in</NextLink> instead. If you lost the letter, ask the board for a new one.
        </Typography>
      </FormStack>
    );
  };

  const handleClaim = async (event) => {
    event.preventDefault();
    if (password !== passwordAgain) {
      setErrorMessage('Those passwords do not match.');
      return;
    }
    setIsSaving(true);
    try {
      await claimAccount({ email, password });
      await refreshSession();
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setIsSaving(false);
    }
  };

  const renderAccountOffer = () => {
    if (!statement) {
      return null;
    }
    if (statement.hasActiveLogin) {
      return (
        <Typography>
          This house already has a login. <NextLink href="/login">Sign in</NextLink> to come back without the letter.
        </Typography>
      );
    }
    if (user && user.householdId) {
      return null;
    }
    if (user) {
      return (
        <FormStack
          onSubmit={async (event) => {
            event.preventDefault();
            await linkToLogin();
            await refreshSession();
          }}
        >
          <Typography>You are signed in as {user.email}. If this is your own house, you can add it to that login.</Typography>
          <Button type="submit" variant="outlined">
            This is my house
          </Button>
        </FormStack>
      );
    }
    return (
      <FormStack onSubmit={handleClaim}>
        <Typography variant="h6" component="h2">
          Optional login
        </Typography>
        <Typography>Save an email and password if you want to open this house later without the letter. Paying does not require it.</Typography>
        <TextField label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        <TextField label="Password" helperText="At least 10 characters" autoComplete="new-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        <TextField label="Password again" type="password" value={passwordAgain} onChange={(event) => setPasswordAgain(event.target.value)} required />
        <Button type="submit" variant="outlined" disabled={isSaving}>
          Create login
        </Button>
      </FormStack>
    );
  };

  const renderBody = () => {
    if (isLoading) {
      return <LoadingState label="Opening the statement" />;
    }
    if (!statement) {
      return renderCodeForm();
    }
    return (
      <>
        <StatementDetails statement={statement} onPay={handlePay} isPaying={isPaying} />
        {renderAccountOffer()}
      </>
    );
  };

  return (
    <PageMain>
      <ErrorAlert message={errorMessage} />
      <NoticeAlert message={notice} />
      {renderBody()}
    </PageMain>
  );
};
