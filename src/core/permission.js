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
