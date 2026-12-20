import { useState } from 'react';
import { emailSchema } from '../schemas';
import { SchemaForm } from './SchemaForm';

/** Asks for an address; the answer is the same whether or not an account exists. */
export function EmailRequestForm({ submitLabel, send, sentMessage }) {
  const [sent, setSent] = useState(false);

  if (sent) return <p role="status">{sentMessage}</p>;

  return (
    <SchemaForm
      schema={emailSchema}
      submitLabel={submitLabel}
      onSubmit={async (values) => {
        await send(values);
        setSent(true);
      }}
      fields={[{ name: 'email', label: 'Email', type: 'email', autoComplete: 'email' }]}
    />
  );
}
