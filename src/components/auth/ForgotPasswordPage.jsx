'use client';

import { useState } from 'react';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { sessionService } from '@/client/services/sessionService';
import { ErrorAlert, FormStack, NoticeAlert, PageMain } from '@/components/layout/PageFrame';

export const ForgotPasswordPage = () => {
  const [email, setEmail] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage('');
    setNotice('');
    try {
      await sessionService.requestReset(email);
      setNotice('If that email has a login, a reset link is on its way. It works for one hour. Check your spam folder too.');
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PageMain>
      <Typography variant="h4" component="h1">
        Forgot your password?
      </Typography>
      <Typography>Enter the email you sign in with. You do not need a login to pay from your letter.</Typography>
      <ErrorAlert message={errorMessage} />
      <NoticeAlert message={notice} />
      <FormStack onSubmit={handleSubmit}>
        <TextField label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" required />
        <Button type="submit" variant="contained" disabled={isSubmitting}>
          Send reset link
        </Button>
      </FormStack>
    </PageMain>
  );
};
