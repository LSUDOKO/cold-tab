/**
 * Asks Jira one permission question. A refusal (4xx) is an answer. A dropped connection, a rate limit or a Jira
 * error is not, so it is asked once more before it counts as no.
 */
export async function askJira(ask, read = () => true) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await ask();
      if (response.ok) return Boolean(await read(response));
      if (response.status !== 429 && response.status < 500) return false;
    } catch {
      // Asked again below; a second failure counts as no.
    }
  }
  return false;
}

const walk = (x, change) => {
  if (Array.isArray(x)) return x.map((y) => walk(y, change));
  return x && typeof x === 'object' ? change(Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v, change)]))) : x;
};

/**
 * What one person gets to see: a row about a ticket they may not open keeps its numbers and loses the ticket key and
 * the file name. Works on any view or list whose rows carry `ticketKey` or `issueKey`, and returns a copy.
 */
export async function hideClosedTickets(io, view) {
  const names = new Set();
  walk(view, (row) => (names.add(row.ticketKey ?? row.issueKey), row));
  names.delete(undefined);
  names.delete(null);
  const closed = new Set((await Promise.all([...names].map(async (key) => ((await io.jira.visibleToUser(key)) ? null : key)))).filter(Boolean));
  return walk(view, (row) => {
    if (!closed.has(row.ticketKey ?? row.issueKey)) return row;
    const { ticketKey, issueKey, filename, ...numbers } = row;
    return { ...numbers, ...(ticketKey && { ticketKey: null }), ...(issueKey && { issueKey: null }), ...(filename && { filename: null }), hidden: true };
  });
}
