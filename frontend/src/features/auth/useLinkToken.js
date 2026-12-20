import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

/** Reads the token from an emailed link, then removes it from the address bar. */
export function useLinkToken() {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const [token, setToken] = useState(null);
  const found = new URLSearchParams(hash.slice(1)).get('token');
  // Adjusted during render so a second link opened on the same page is picked up.
  if (found && found !== token) setToken(found);

  useEffect(() => {
    if (hash) navigate({ hash: '' }, { replace: true });
  }, [hash, navigate]);

  return token;
}
