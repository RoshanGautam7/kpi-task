import { Button } from '@/components/ui/Button';
import { useMembers } from './hooks';

/**
 * Checkboxes for active teammates, plus anyone already chosen who has since left.
 * `only` limits the choice to those ids, such as the members of a project.
 */
export function MemberPicker({ label, value, onChange, only, disabled, error }) {
  const members = useMembers();
  const options = (members.data ?? []).filter(
    (member) =>
      value.includes(member.id) ||
      (member.status === 'ACTIVE' && (!only || only.includes(member.id))),
  );
  const toggle = (id) =>
    onChange(value.includes(id) ? value.filter((other) => other !== id) : [...value, id]);
  const all = options.length > 1 && options.every((member) => value.includes(member.id));

  return (
    <fieldset className="grid min-w-0 gap-1.5" disabled={disabled}>
      <legend className="mb-1.5 text-[13px] font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((member) => (
          <label
            key={member.id}
            className="border-line has-checked:border-accent has-checked:bg-accent-soft flex min-h-11 items-center gap-2 rounded-lg border px-3 sm:min-h-9"
          >
            <input
              type="checkbox"
              className="accent-accent size-4"
              checked={value.includes(member.id)}
              onChange={() => toggle(member.id)}
            />
            <span>{member.fullName}</span>
          </label>
        ))}
        {options.length > 1 && (
          <Button
            variant="ghost"
            size="sm"
            className="self-center"
            onClick={() => onChange(all ? [] : options.map((member) => member.id))}
          >
            {all ? 'Clear all' : 'Select all'}
          </Button>
        )}
      </div>
      {members.isSuccess && options.length === 0 && (
        <p className="text-muted text-xs">No one to choose yet. Add people to the project first.</p>
      )}
      {members.isError && <p className="text-danger text-xs">Could not load the team.</p>}
      {error && <p className="text-danger text-xs">{error}</p>}
    </fieldset>
  );
}
