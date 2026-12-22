import React, { useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';
import { Box, Heading, Image, Inline, Link, Lozenge, SectionMessage, Stack, Text, xcss } from '@forge/react';

import header from './header.png';

export { fmtMinutes } from '../engine/verdict.js';

/** The brand strip at the top of the overview and settings pages. Source: docs/brand/app-header.html */
export const BrandHeader = () => (
  <Image src={header} width="100%" alt="Cold Tab. A running tab of warm time for every batch of medicine. Release, hold or reject: a person signs." />
);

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

const OUTCOMES = { pass: ['success', 'Pass'], release: ['success', 'Release'], hold: ['moved', 'Hold'], reject: ['removed', 'Reject'] };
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

/** A link to a ticket, or a plain note when the person may not open it. */
export const Ticket = ({ issueKey }) => (issueKey ? <Link href={`/browse/${issueKey}`}>{issueKey}</Link> : <Text>Ticket you cannot open</Text>);

const statCard = xcss({ borderRadius: 'border.radius.200', flexGrow: 1, minWidth: '150px' });
const TONES = { neutral: 'color.background.neutral', good: 'color.background.success', warn: 'color.background.warning', bad: 'color.background.danger', info: 'color.background.information' };

/** A row of key numbers. Each stat is { label, value, hint?, tone? }; the tone only colours the card. */
export const Stats = ({ stats }) => (
  <Inline space="space.150" shouldWrap grow="fill">
    {stats.map((stat) => (
      <Box key={stat.label} xcss={statCard} padding="space.150" backgroundColor={TONES[stat.tone] ?? TONES.neutral}>
        <Stack space="space.050">
          <Text size="small" weight="medium">{stat.label}</Text>
          <Heading size="medium">{stat.value}</Heading>
          {stat.hint ? <Text size="small">{stat.hint}</Text> : null}
        </Stack>
      </Box>
    ))}
  </Inline>
);
