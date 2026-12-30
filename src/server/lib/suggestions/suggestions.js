import { Suggestion } from '@/server/models/Suggestion';
import { HttpError } from '@/server/lib/http';
import { requireLedgerAccess } from '@/server/lib/auth/guards';
import { optionalText, requireObjectId, requireText } from '@/server/lib/validation';
import { requirePracticeSite } from '@/server/lib/suggestions/practice';
import { csvCell } from '@/shared/csv';
import { SUGGESTION_STATUSES, suggestionStatusLabel } from '@/shared/suggestions';

const toPublicSuggestion = (suggestion) => {
  return {
    id: String(suggestion._id),
    text: suggestion.text,
    fromName: suggestion.fromName,
    byEmail: suggestion.byEmail,
    status: suggestion.status,
    createdAt: new Date(suggestion.createdAt).toISOString(),
    answers: suggestion.answers.map((answer) => ({
      at: new Date(answer.at).toISOString(),
      status: answer.status,
      note: answer.note || '',
      byEmail: answer.byEmail,
    })),
  };
};

export const listSuggestions = async () => {
  requirePracticeSite();
  await requireLedgerAccess();
  const suggestions = await Suggestion.find({}).sort({ createdAt: -1, _id: -1 }).lean();
  return suggestions.map(toPublicSuggestion);
};

export const addSuggestion = async (input) => {
  requirePracticeSite();
  const actor = await requireLedgerAccess();
  const suggestion = await Suggestion.create({
    text: requireText(input.text, 'suggestion', 2000),
    fromName: requireText(input.fromName, 'name', 80),
    byEmail: actor.email,
  });
  return toPublicSuggestion(suggestion);
};

export const answerSuggestion = async (input) => {
  requirePracticeSite();
  const actor = await requireLedgerAccess();
  const id = requireObjectId(input.suggestionId, 'suggestion');
  if (!SUGGESTION_STATUSES.includes(input.status)) {
    throw new HttpError(400, 'Choose an answer.');
  }
  const answer = {
    at: new Date(),
    status: input.status,
    note: optionalText(input.note, 1000),
    byEmail: actor.email,
  };
  const suggestion = await Suggestion.findOneAndUpdate(
    { _id: id },
    { $set: { status: input.status }, $push: { answers: answer } },
    { returnDocument: 'after' },
  ).lean();
  if (!suggestion) {
    throw new HttpError(404, 'That suggestion was not found.');
  }
  return toPublicSuggestion(suggestion);
};

export const exportSuggestionsCsv = async () => {
  const suggestions = await listSuggestions();
  // A leading = + - or @ would run as a formula in a spreadsheet.
  const textCell = (value) => csvCell(/^[=+\-@]/.test(value) ? `'${value}` : value);
  const lines = ['date,from,suggestion,decision,answers'];
  for (const suggestion of suggestions) {
    const answers = suggestion.answers
      .map((answer) => `${answer.at.slice(0, 10)} ${suggestionStatusLabel(answer.status)} (${answer.byEmail}): ${answer.note}`)
      .join('\n');
    lines.push([
      suggestion.createdAt.slice(0, 10),
      textCell(suggestion.fromName),
      textCell(suggestion.text),
      csvCell(suggestionStatusLabel(suggestion.status)),
      csvCell(answers),
    ].join(','));
  }
  return lines.join('\n');
};
