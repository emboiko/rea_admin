'use client';

import { useState } from 'react';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import NextLink from 'next/link';
import { sessionService } from '@/client/services/sessionService';
import { ErrorAlert, FormStack, NoticeAlert, PageMain } from '@/components/layout/PageFrame';

export const ResetPasswordPage = ({ token }) => {
  const [password, setPassword] = useState('');
  const [passwordAgain, setPasswordAgain] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isDone, setIsDone] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage('');
    if (password !== passwordAgain) {
      setErrorMessage('Those passwords do not match.');
      return;
    }
    setIsSubmitting(true);
    try {
      await sessionService.completeReset({ token, password });
      setIsDone(true);
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderBody = () => {
    if (isDone) {
      return (
        <>
          <NoticeAlert message="Your password was changed." />
          <Typography>
            <NextLink href="/login">Sign in</NextLink> with the new password. Any device that was signed in before has been signed out.
          </Typography>
        </>
      );
    }
    return (
      <FormStack onSubmit={handleSubmit}>
        <TextField label="New password" helperText="At least 10 characters" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" required />
        <TextField label="New password again" type="password" value={passwordAgain} onChange={(event) => setPasswordAgain(event.target.value)} autoComplete="new-password" required />
        <Button type="submit" variant="contained" disabled={isSubmitting}>
          Change password
        </Button>
        <Typography>
          Link not working? <NextLink href="/forgot-password">Ask for a new one</NextLink>.
        </Typography>
      </FormStack>
    );
  };

  return (
    <PageMain>
      <Typography variant="h4" component="h1">
        Choose a new password
      </Typography>
      <ErrorAlert message={errorMessage} />
      {renderBody()}
    </PageMain>
  );
};
