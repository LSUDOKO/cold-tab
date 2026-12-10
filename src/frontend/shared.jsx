import React, { useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';
import { Lozenge, SectionMessage, Text } from '@forge/react';

export { fmtMinutes } from '../engine/verdict.js';

/** Calls a resolver and turns a returned `{ error }` into a thrown error. */
export async function call(name, payload) {
  const result = await invoke(name, payload);
  if (result?.error) throw new Error(result.error);
  return result;
}

/** Loads a screen's view and runs its actions. Most actions answer with the fresh view. */
export function useScreen() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(true);
  const act = async (name, payload, keepView = false) => {
    setBusy(true);
    setError(null);
    try {
      const result = await call(name, payload);
      if (!keepView) setData(result);
      return result;
    } catch (e) {
      setError(e.message);
      return null;
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    act('view');
  }, []);
  return { data, error, busy, act };
}

export const when = (ms) => `${new Date(ms).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
export const field = (setter) => (event) => setter(event.target.value);

const OUTCOMES = { release: ['success', 'Release'], hold: ['moved', 'Hold'], reject: ['removed', 'Reject'] };
export const Outcome = ({ outcome }) => {
  const [appearance, label] = OUTCOMES[outcome] ?? ['default', outcome];
  return <Lozenge appearance={appearance} isBold>{label}</Lozenge>;
};

export const ErrorNote = ({ error }) =>
  error ? (
    <SectionMessage appearance="error" title="That did not work">
      <Text>{error}</Text>
    </SectionMessage>
  ) : null;

export const cells = (...content) => content.map((c, i) => ({ key: `c${i}`, content: c }));
export const head = (...titles) => ({ cells: titles.map((t, i) => ({ key: `h${i}`, content: t })) });
