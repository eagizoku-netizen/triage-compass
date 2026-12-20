import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Heading, Inline, Lozenge, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

// Current (non-legacy) Lozenge appearances from @forge/react.
const BAND_APPEARANCE = { Now: 'danger', Next: 'information', Soon: 'neutral', Later: 'discovery', Done: 'success' };

const Row = ({ item, highlight }) => (
  <Stack space="space.050">
    <Inline space="space.100" alignBlock="center">
      <Lozenge appearance={BAND_APPEARANCE[item.band] || 'neutral'}>{`${item.band} · ${item.score}`}</Lozenge>
      <Text>{`${highlight ? '▶ ' : ''}${item.key} — ${item.summary}`}</Text>
    </Inline>
    <Text>{item.reasons.slice(0, 2).map(r => `${r.reason} (${r.points > 0 ? '+' : ''}${r.points})`).join(' · ')}</Text>
    <Text>{`Next: ${item.nextAction}`}</Text>
  </Stack>
);

const App = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let cancelled = false;
    invoke('getTriage')
      .then(result => { if (!cancelled) setData(result); })
      .catch(e => { if (!cancelled) setError(String(e?.message || e)); });
    return () => { cancelled = true; };
  }, []);
  if (error) return <SectionMessage appearance="error" title="Triage Compass could not load"><Text>{error}</Text></SectionMessage>;
  if (!data) return <Inline space="space.100" alignBlock="center"><Spinner label="Scoring the queue" /><Text>Scoring the queue…</Text></Inline>;
  return (
    <Stack space="space.200">
      <Heading size="medium" as="h3">This issue</Heading>
      <Row item={data.current} highlight />
      <Heading size="medium" as="h3">{`Top of the ${data.projectKey} queue`}</Heading>
      {data.queue.length
        ? data.queue.map(item => <Row key={item.key} item={item} highlight={item.key === data.current.key} />)
        : <Text>No open issues in this project.</Text>}
      <Text>Scores are deterministic and explainable — every point comes from a Jira field. Ask the Triage Compass agent or MCP tools for the same ranking anywhere.</Text>
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
