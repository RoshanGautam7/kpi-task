import { useMembers } from './hooks';

/** Checkboxes for active teammates, plus anyone already chosen who has since left. */
export function MemberPicker({ label, value, onChange, disabled, error }) {
  const members = useMembers();
  const options = (members.data ?? []).filter(
    (member) => member.status === 'ACTIVE' || value.includes(member.id),
  );
  const toggle = (id) =>
    onChange(value.includes(id) ? value.filter((other) => other !== id) : [...value, id]);

  return (
    <fieldset className="grid gap-1.5" disabled={disabled}>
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
      </div>
      {members.isError && <p className="text-danger text-xs">Could not load the team.</p>}
      {error && <p className="text-danger text-xs">{error}</p>}
    </fieldset>
  );
}
