// A deadline moves later only through "extend", which needs a reason, so the
// record of why it moved cannot be skipped by editing the date.
import { toDay } from '../../lib/dates.js';
import { ValidationError } from '../../lib/errors.js';

const refuse = (message) => new ValidationError([{ field: 'body.dueDate', message }]);

/** For ordinary edits. `current` is the stored date; `next` is what was sent. */
export function checkEditedDueDate(current, next) {
  if (next === undefined || !current) return;
  if (next === null || next > toDay(current)) {
    throw refuse('To move a deadline later, use Extend deadline and say why');
  }
}

export function checkExtension(current, next) {
  if (!current) throw refuse('There is no deadline to extend. Set one first.');
  if (next <= toDay(current)) throw refuse('Choose a date after the current deadline');
}
