export const SUGGESTION_STATUSES = ['open', 'yes', 'no', 'done'];

const LABELS = {
  open: 'Not decided',
  yes: 'Yes, do it',
  no: 'No',
  done: 'Done',
};

export const suggestionStatusLabel = (status) => {
  return LABELS[status] || status;
};
