import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

const zodResolver = (schema) => async (values) => {
  const result = schema.safeParse(values);
  if (result.success) return { values: result.data, errors: {} };
  const errors = {};
  for (const issue of result.error.issues) {
    errors[issue.path[0]] ??= { type: 'validate', message: issue.message };
  }
  return { values: {}, errors };
};

/**
 * A validated form. `fields` are Input props with a `name`. Errors from the API
 * appear beside their field, or above the button.
 */
export function SchemaForm({ schema, fields, submitLabel, onSubmit, children }) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: Object.fromEntries(fields.map((field) => [field.name, ''])),
  });

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values, reset);
    } catch (error) {
      let placed = false;
      for (const { field, message } of error.errors ?? []) {
        const name = field.replace(/^body\./, '');
        if (!fields.some((item) => item.name === name)) continue;
        setError(name, { type: 'server', message });
        placed = true;
      }
      if (!placed) setError('root.server', { message: error.message });
    }
  });

  return (
    <form className="grid gap-4" onSubmit={submit} method="post" noValidate>
      {fields.map(({ name, ...props }) => (
        <Input key={name} {...props} {...register(name)} error={errors[name]?.message} />
      ))}
      {errors.root?.server && (
        <p role="alert" className="text-danger text-sm">
          {errors.root.server.message}
        </p>
      )}
      <Button type="submit" loading={isSubmitting}>
        {submitLabel}
      </Button>
      {children}
    </form>
  );
}
