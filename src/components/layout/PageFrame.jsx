'use client';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import { styled } from '@mui/material/styles';
import Typography from '@mui/material/Typography';

export const PageMain = styled('main')(({ theme }) => ({
  width: '100%',
  maxWidth: 1040,
  margin: '0 auto',
  padding: theme.spacing(3),
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(3),
}));

export const FormStack = styled('form')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(2),
  maxWidth: 520,
}));

export const ButtonRow = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  gap: theme.spacing(1.5),
  alignItems: 'center',
}));

export const FormHint = styled(Typography)(({ theme }) => ({
  padding: theme.spacing(1, 1.25),
  borderLeft: `3px solid ${theme.vars.palette.primary.main}`,
  borderRadius: theme.shape.borderRadius,
  backgroundColor: theme.vars.palette.action.hover,
  color: theme.vars.palette.text.secondary,
}));

// Sticks to the top of the window so a message is seen from a form further down the page.
const PageAlert = styled(Alert)(({ theme }) => ({
  position: 'sticky',
  top: theme.spacing(1),
  zIndex: 2,
}));

export const ErrorAlert = ({ message }) => {
  if (!message) {
    return null;
  }
  return <PageAlert severity="error">{message}</PageAlert>;
};

export const NoticeAlert = ({ message }) => {
  if (!message) {
    return null;
  }
  return <PageAlert severity="success">{message}</PageAlert>;
};

export const LoadingState = ({ label }) => {
  return (
    <ButtonRow>
      <CircularProgress size={22} />
      <Typography>{label}</Typography>
    </ButtonRow>
  );
};

export const ConfirmDialog = ({ open, title, body, confirmLabel, isBusy, isBlocked, children, onConfirm, onCancel }) => {
  const handleClose = () => {
    if (!isBusy) {
      onCancel();
    }
  };
  return (
    <Dialog open={open} onClose={handleClose}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{body}</DialogContentText>
        {children}
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose} disabled={isBusy}>
          Cancel
        </Button>
        <Button variant="contained" color="warning" onClick={onConfirm} disabled={isBusy || isBlocked}>
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
